import { quadSail, fanFin, wing, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';
import { rng } from '../engine/textures.js';

// Shark-jaw junk brig after Jotade (2022).
// Read: stubby tan plank hull with teal and gold trim, a riveted iron shark head prow with a teal
// eye and a twin-barrel cannon in its open maw, three red fully-battened junk sails with a white
// crest, crow's nest and red flag, four teal planing oars per side, and a red crescent tail fin
// around a stern propeller housing.
const crest = (g, w, h) => {
  g.translate(w * 0.42, h * 0.38); g.rotate(-0.2);
  g.strokeStyle = 'rgba(158,136,108,0.86)'; g.lineWidth = w * 0.03; g.lineCap = 'square';
  g.strokeRect(-w * 0.13, -w * 0.13, w * 0.26, w * 0.26);
  g.beginPath(); g.moveTo(-w * 0.1, -w * 0.05); g.lineTo(w * 0.1, -w * 0.05); g.moveTo(-w * 0.08, w * 0.03); g.lineTo(w * 0.08, w * 0.03);
  g.moveTo(0, -w * 0.12); g.lineTo(0, w * 0.12); g.moveTo(-w * 0.09, w * 0.1); g.lineTo(w * 0.09, -w * 0.1); g.stroke();
};

// tooth sockets along a jaw rim: drop (or rise) to the mouth face at station z, walk outward to the
// edge, then step back inboard. The sculpt cuts a socket at each point and build() roots a fang in it.
const rimSockets = (f, z0, z1, dz, from, dirY, inX, dy) => {
  const out = [];
  for (let z = z0; z < z1; z += dz) for (const sd of [1, -1]) {
    const face = S.probe(f, [0, from, z], [0, dirY, 0], 6);
    if (!face) continue;
    const h = S.probe(f, [0, face.p[1] - dirY * 0.18, z], [sd, 0, 0], 5);
    if (h) out.push([(h.p[0] - sd * 0.2) * inX, face.p[1] + dy, z]);
  }
  return out;
};
// socket field: a gum-lined ellipsoidal pit at each point, elongated along the tooth axis
const sockets = (pts, r, color) => {
  const f = (x, y, z) => {
    let d = 1e9;
    for (const p of pts) { const dz = z - p[2]; if (dz > r * 2 || dz < -r * 2) continue; const dx = (x - p[0]) / r, dy = (y - p[1]) / (r * 1.5), dd = (dx * dx + dy * dy + (dz / r) * (dz / r)); if (dd < d) d = dd; }
    return (Math.sqrt(d) - 1) * r;
  };
  return S.recolor(f, color);
};
// gum collar: a raised torus around each socket mouth so the pit reads at a glance
const collars = (pts, R, t, color) => S.recolor((x, y, z) => {
  let d = 1e9;
  for (const p of pts) { const dz = z - p[2]; if (dz > R * 2 || dz < -R * 2) continue; const q = Math.hypot(x - p[0], dz) - R, dd = Math.hypot(q, y - p[1]) - t; if (dd < d) d = dd; }
  return d;
}, color);

export default {
  id: 'shark',
  name: 'Saw-Jaw Brig',
  archetype: 'Shark-jaw junk brig',
  credit: 'after Jotade (2022)',
  reference: '../references/_ - 2026-12-14T094219.005.jpeg',
  length: 26,
  com: [0, -0.5, 0],
  view: { az: -72, el: 6, dist: 80, target: [0, 6, 0] },
  // Sculpts are pure SDF factories, baked to ships/baked/ by scripts/bake.mjs.
  sculpts: {
    skull: () => {
      const iron = 0x8c776a, dark = 0x24160f, red = 0xb8362a;
      let f = S.union(S.ellipsoid([0, 2.7, 11.2], [3.3, 1.95, 3.4]), S.ellipsoid([0, 2.45, 15.2], [2.35, 1.3, 4.7]), 1.3);
      f = S.union(f, S.cone([0, 2.35, 17], [0, 2.0, 20.1], 1.15, 0.32), 0.8);
      f = S.union(f, S.mirrorX(S.cone([1.5, 4.05, 9.4], [2.25, 3.75, 14.2], 0.6, 0.26)), 0.55);
      f = S.intersect(f, (x, y, z) => 1.0 - y + Math.max(0, 9.4 - z) * 0.6, 0.25);
      // riveted hard plate: flat sheets with chamfered, lightly rolled edges stepping over each other
      f = S.displace(f, S.plating({ len: 1.55, arc: 0.62, lift: 0.055, groove: 0.03, gw: 0.07, rim: 0.008, center: [0, 2.4], origin: 8.2, seed: 7, hard: true }));
      f = S.displace(f, S.hammered(0.006, 9, 3));
      f = S.wornMetal(S.recolor(f, iron), { patina: 0x4a3c30, scratch: 0xc4b6a4, seed: 3 });
      f = S.subtract(f, S.mirrorX(S.sphere([2.35, 3.15, 12.75], 0.72, dark)), 0.1);
      f = S.union(f, S.mirrorX(S.cone([2.36, 3.15, 12.75], [2.86, 3.22, 12.55], 0.78, 0.62, dark)), 0.12);
      f = S.subtract(f, S.mirrorX(S.sphere([2.985, 3.24, 12.5], 0.52, dark)), 0.05);
      f = S.subtract(f, S.mirrorX(S.ellipsoid([0.55, 2.05, 19.55], [0.1, 0.09, 0.16], dark)), 0.04);
      for (const z of [9.6, 10.15, 10.7]) f = S.subtract(f, S.mirrorX(S.box([3.05, 2.1, z], [0.5, 0.75, 0.06], 0.03, [0, 0, 0], dark)), 0.04);
      const horn = S.strand([[0, 3.1, 17.4], [0, 3.8, 19.4], [0, 4.6, 21.0], [0, 5.5, 22.3]], [0.6, 0.38, 0.2, 0.03], red);
      f = S.union(f, S.paint(horn, (x, y, z) => (19.9 - z) * 0.9, iron), 0.3);
      const pts = rimSockets(f, 11.2, 19.6, 0.6, 2.6, -1, 0.84, 0.02);
      f = S.union(f, collars(pts, 0.33, 0.045, 0x5e3a30), 0.2);
      f = S.subtract(f, sockets(pts, 0.31, 0x2a0c08), 0.06);
      return { sdf: f, sockets: pts, bounds: [[-3.8, 0.4, 7.6], [3.8, 6.0, 22.8]], cell: 0.048, smooth: 1 };
    },
    jaw: () => {
      const iron = 0x7e6a5e, dark = 0x24160f;
      let f = S.union(S.ellipsoid([0, -0.7, 12.0], [3.0, 1.45, 3.6]), S.cone([0, -0.55, 13.5], [0, -0.55, 18.6], 1.75, 0.5), 1.0);
      f = S.intersect(f, (x, y, z) => y - 0.25, 0.2);
      f = S.displace(f, S.plating({ len: 1.5, arc: 0.7, lift: 0.05, groove: 0.03, gw: 0.07, rim: 0.008, center: [0, -0.4], origin: 8.6, seed: 9, hard: true }));
      f = S.displace(S.wornMetal(S.recolor(f, iron), { patina: 0x4a3c30, scratch: 0xc4b6a4, seed: 5 }), S.hammered(0.006, 9, 5));
      f = S.subtract(f, S.ellipsoid([0, 0.35, 14.5], [1.6, 0.55, 4.4], dark), 0.2);
      f = S.rotate(f, [0, 0.4, 9.2], [0.14, 0, 0]);
      const pts = rimSockets(f, 11.4, 18.6, 0.64, -1.0, 1, 0.8, -0.02);
      f = S.union(f, collars(pts, 0.26, 0.045, 0x5e3a30), 0.2);
      f = S.subtract(f, sockets(pts, 0.24, 0x2a0c08), 0.06);
      return { sdf: f, sockets: pts, bounds: [[-3.6, -3.4, 8.0], [3.6, 1.6, 19.8]], cell: 0.048, smooth: 1 };
    },
  },
  build(k, THREE) {
    const plank = k.wood(0xa9743e, { seed: 101, planks: 9 });
    const deck = k.wood(0xb9895a, { seed: 102, planks: 14 });
    const belly = k.metal(0x5e5650, { plates: true, cells: [6, 3], rust: 0.35, roughness: 0.6, metalness: 0.5 });
    const iron = k.metal(0x9a8478, { plates: true, cells: [3, 3], rust: 0.45, roughness: 0.55, metalness: 0.6 });
    const teal = k.matte(0x3fb3a3, 0.6);
    const gold = k.brass(0xd6a73a);
    const redPaint = k.matte(0xc0392e, 0.7);
    const spar = k.wood(0x6a4326, { seed: 103 });
    const gun = k.metal(0x2b2b2d, { roughness: 0.4, metalness: 0.85 });
    const enamel = k.enamelMat();

    const H = k.hull({
      mat: plank, deckMat: deck, plank: 2.4, rail: k.wood(0x8a2a20, { seed: 104 }), railHeight: 1.0, strakes: 8, lap: 0.12, tumble: 0.1, sheer: [0.6, 0.3], seed: 5, seams: 3.2, seamDepth: 0.05,
      stations: [
        { z: -11.5, hw: 2.0, top: 3.4, bot: 0.4 },
        { z: -9, hw: 3.2, top: 2.6, bot: -2.6, vee: 0.8 },
        { z: -2, hw: 3.6, top: 1.8, bot: -3.6, vee: 0.85 },
        { z: 5, hw: 3.4, top: 1.8, bot: -3.4, vee: 0.9 },
        { z: 9, hw: 2.8, top: 2.0, bot: -2.8 },
      ],
      weatherOpts: { dust: 0.35, grime: 0.4 },
    });
    k.hull({
      mat: belly, plank: 4, obstacle: false, keel: gun, rivets: { s: [0.12, 0.3], spacing: 0.7, r: 0.07, mat: gold },
      stations: [
        { z: -9.6, hw: 2.9, top: -1.2, bot: -2.8, vee: 1.1 },
        { z: -2, hw: 3.66, top: -1.6, bot: -3.9, vee: 1.1 },
        { z: 5, hw: 3.46, top: -1.6, bot: -3.7, vee: 1.1 },
        { z: 9.2, hw: 2.9, top: -1.2, bot: -3.0 },
      ],
    });
    k.both((s) => {
      k.tube([[s * 3.1, 2.5, -9.6], [s * 3.62, 1.4, -2], [s * 3.42, 1.4, 5], [s * 2.85, 1.6, 9]], 0.16, teal);
      k.tube([[s * 3.2, 1.9, -9.4], [s * 3.64, 0.8, -2], [s * 3.44, 0.8, 5], [s * 2.9, 1.0, 9]], 0.09, gold);
      for (let z = -6; z <= 5; z += 3.4) {
        k.porthole([s * 3.62, -0.9, z], [s, 0, 0], 0.55, 0x1a1410, { rim: gold, glass: true });
      }
    });
    k.cabin({ profile: [[-11.6, 2.6], [-7.6, 2.0], [-7.6, 4.6], [-8.2, 5.2], [-11.0, 5.4], [-11.9, 4.8]], width: 6.2, mat: plank, trim: gold, bevel: 0.18 });
    k.tube([[-3.2, 5.25, -7.8], [-3.25, 5.5, -10.9], [3.25, 5.5, -10.9], [3.2, 5.25, -7.8]], 0.09, gold, { segs: 24 });
    k.both((s) => { for (const z of [-8.6, -10.2]) k.pane([s * 3.12, 3.9, z], [s, 0, 0], 0.9, 0.9, 0xffc66a, gold); });
    for (const x of [-1.6, 0, 1.6]) k.pane([x, 3.9, -11.75], [0, 0.2, -1], 0.9, 0.9, 0xffc66a, gold);

    // shark head prow: sculpted plated skull and dropped jaw (baked SDF), bone teeth probed onto the
    // jaw rims, wet dark eye in a hollowed socket boss, hinge bosses, twin-barrel cannon in the maw
    const ironS = k.sculptMat(0.48, 0.72);
    k.sculpt('skull', ironS);
    k.sculpt('jaw', ironS);
    const skullF = this.sculpts.skull().sdf, jawF = this.sculpts.jaw().sdf;
    // mouth lining: wet dark flesh lit by a falloff baked into vertex colours, bright at the lips
    // and sinking to near-black at the gullet, so the cavity has depth instead of a flat black card
    const flesh = k.matte(0x5a201a, 0.45, { vertexColors: true, side: THREE.DoubleSide });
    const falloff = (m, z0 = 9.0, z1 = 17.5, lo = 0.03) => {
      const g = m.geometry, pos = g.attributes.position, c = new Float32Array(pos.count * 3), w = new THREE.Vector3(); m.updateMatrix();
      for (let i = 0; i < pos.count; i++) { const t = Math.min(1, Math.max(0, (w.fromBufferAttribute(pos, i).applyMatrix4(m.matrix).z - z0) / (z1 - z0))), v = lo + (1 - lo) * t * t * (3 - 2 * t); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return m;
    };
    const lining = falloff(k.loft({ mat: flesh, stations: [
      { z: 9.5, hw: 2.4, top: 1.5, bot: -1.0 }, { z: 13.5, hw: 1.9, top: 1.3, bot: -0.6 }, { z: 17, hw: 1.1, top: 1.3, bot: -0.2 }, { z: 18.6, hw: 0.3, top: 1.2, bot: 0.2 }] }).shell);
    lining.geometry.attributes.color.array.forEach((v, i, a) => { a[i] = v * v; }); // squared: the gloom closes in fast behind the fangs
    // ribbed palate: transverse rugae laid on the roof of the mouth, fading back with the lining
    for (let z = 10.2; z < 16.9; z += 0.5) {
      const pts = [];
      for (let x = -1.5; x <= 1.5001; x += 0.25) { const h = k.surfaceHit([x, 0.5, z + 0.12 * Math.abs(x)], [0, 1, 0], { max: 2, back: 0, double: true }); if (h && h.object === lining) pts.push(h.point.clone().add(new THREE.Vector3(0, -0.03, 0))); }
      if (pts.length > 3) falloff(k.tube(pts, 0.07 - (16.9 - z) * 0.003, flesh, { segs: 24, radial: 6 }));
    }
    // fangs rooted in the sockets the sculpt cut: tapered curved teeth with enamel staining at the
    // root and a slight inward roll, each sunk 0.12 m into its pit
    const tooth = (p0, dir, len, rad) => {
      const D = new THREE.Vector3(...dir).normalize(), side = new THREE.Vector3().crossVectors(D, new THREE.Vector3(0, 0, 1)).normalize();
      const a = p0.clone().addScaledVector(D, -0.12), b = p0.clone().addScaledVector(D, len * 0.5).addScaledVector(side, len * 0.1 * Math.sign(p0.x || 1));
      const c = p0.clone().addScaledVector(D, len).addScaledVector(side, len * 0.26 * Math.sign(p0.x || 1));
      k.tendril([a, b, c], rad, rad * 0.02, enamel, { segs: 10, radial: 9, taper: 0.75, colorStain: 0x6a5232, gradient: [0xa88a58, 0xdccaa2, 0x8e9a9c] });
    };
    const R3 = rng(77);
    this.sculpts.skull().sockets.forEach((p) => { const p0 = new THREE.Vector3(...p); tooth(p0, [p0.x * 0.1, -1, 0.16], 1.4 + R3() * 0.55, 0.27 + R3() * 0.06); });
    this.sculpts.jaw().sockets.forEach((p) => { const p0 = new THREE.Vector3(...p); tooth(p0, [p0.x * 0.1, 1, 0.2], 0.85 + R3() * 0.45, 0.19 + R3() * 0.045); });
    // cavity: tongue, floor and a throat that recedes into shadow
    const mouth = k.matte(0x4a1a16, 0.55);
    k.loft({ mat: mouth, closeTop: true, stations: [
      { z: 10.6, hw: 1.6, top: 0.4, bot: -1.3, wall: 0.8 }, { z: 13.5, hw: 1.7, top: 0.5, bot: -1.2, wall: 0.85 }, { z: 16.5, hw: 1.1, top: 0.6, bot: -0.7 }] });
    k.mesh(new THREE.SphereGeometry(1.35, 20, 14), k.matte(0x6b2622, 0.42), { pos: [0, -0.35, 13.6], scale: [1.05, 0.42, 1.75] });
    // throat: a hollow gullet tapering back into the hull, ringed with cartilage, lining darkening
    // to almost nothing at the far end instead of a flat black disc
    falloff(k.lathe([[1.0, 0], [0.92, 0.3], [0.66, 0.65], [0.34, 0.92], [0.18, 1], [0, 1]], [0, 0.1, 11.6], [0, 0.1, 8.6], flesh, 24));
    for (const [z, r] of [[11.1, 0.92], [10.55, 0.8], [10.0, 0.62], [9.5, 0.45]]) falloff(k.mesh(new THREE.TorusGeometry(r, 0.045, 6, 28), flesh, { pos: [0, 0.1, z] }));
    // bolts on the plate corners: probe out from the skull axis on the plating grid
    // rivet rows: small iron heads in a line just behind each plate's proud edge and down each seam,
    // the way sheet armour is actually fastened (a few big gold knobs read as upholstery buttons)
    const bp = [], bn = [];
    for (const [F, cy, z0, z1, len, arc, org] of [[skullF, 2.4, 9.0, 19, 1.55, 0.62, 8.2], [jawF, -0.4, 9.4, 17.5, 1.5, 0.7, 8.6]])
      for (let zi = Math.ceil((z0 - org) / len); org + zi * len < z1; zi++) for (let a = -2; a <= 4; a++) k.both((sd) => {
        const a0 = (a - (zi & 1) * 0.5) * arc;
        for (let i = 1; i < 5; i++) {
          const ang = a0 + (arc * i) / 5, z = org + zi * len + 0.14;
          const h = S.probe(F, [0, cy, z], [sd * Math.cos(ang), Math.sin(ang), 0], 6);
          if (h && Math.abs(h.n[2]) < 0.8) { bp.push(h.p); bn.push(h.n); }
        }
        for (let i = 1; i < 4; i++) {
          const ang = a0 + 0.09, z = org + zi * len + (len * i) / 4;
          const h = S.probe(F, [0, cy, z], [sd * Math.cos(ang), Math.sin(ang), 0], 6);
          if (h && Math.abs(h.n[2]) < 0.8) { bp.push(h.p); bn.push(h.n); }
        }
      });
    k.studs(bp, bn, 0.055, k.brass(0x8a7a6a), { jitter: 0.15 });
    k.both((s) => {
      // eye seated in the hollowed iron socket boss (its axis), the bezel standing in for lids
      k.organicEye([s * 2.51, 3.17, 12.69], [s * 0.5, 0.07, -0.2], 0.5, { iris: 0x1f5a52, lidMat: false, glow: 0.35, seed: 11, sink: 0.35 });
      k.lathe([[0, 0], [1.3, 0], [1.38, 0.25], [1.2, 0.75], [0.6, 1], [0, 1]], [s * 2.75, 0.55, 9.5], [s * 3.35, 0.55, 9.5], iron, 28);
      k.lathe([[0, 0], [0.55, 0], [0.58, 0.4], [0.4, 0.8], [0, 1]], [s * 3.3, 0.55, 9.5], [s * 3.62, 0.55, 9.5], k.brass(0x7c6e60), 18);
    });
    // twin cannon seated low on the tongue and run out just short of the front fangs, so the upper fang row reads
    k.both((s) => k.lathe([[0, 0], [0.3, 0], [0.29, 0.85], [0.37, 0.88], [0.37, 1], [0.18, 1]], [s * 0.4, 0.0, 11.8], [s * 0.4, 0.0, 17.9], gun, 16));
    k.lathe([[0, 0], [0.85, 0], [0.9, 0.3], [0.76, 0.7], [0.48, 1]], [0, 0.0, 10.9], [0, 0.0, 12.6], gun, 18);
    k.both((s) => k.mesh(new THREE.TorusGeometry(0.32, 0.07, 8, 16), gold, { pos: [s * 0.4, 0.0, 17.8] }));

    k.helm([0, 6.37, -9.4], { r: 0.7, mat: spar, trim: gold, post: 1.0 }); // on the poop roof, where the hero framing sees it

    // deck clutter: cargo, hawser coils, a bow swivel gun, hatch grating
    const deckAt = (t, s, dy = 0) => { const p = H.at(t, Math.min(0.14, s)); const q = H.at(t, 1 - Math.min(0.14, s)); const top = H.at(t, 0.0); return [((s < 0.5 ? p.x : q.x) * 0.68), top.y + dy, p.z]; };
    for (const [t, s, w] of [[0.30, 0.22, 1.1], [0.36, 0.26, 0.85], [0.33, 0.24, 0.7], [0.40, 0.28, 0.8], [0.62, 0.78, 1.1], [0.58, 0.74, 0.9], [0.66, 0.80, 0.85], [0.52, 0.74, 0.9], [0.70, 0.22, 0.9], [0.26, 0.24, 0.8], [0.45, 0.80, 0.65], [0.75, 0.24, 0.6]])
      k.crate(deckAt(t, s, w * 0.5), [w, w * 0.8, w * 1.1], plank, gold, [0, (t * 9) % 0.6 - 0.3, 0]);
    for (const [t, s, r] of [[0.44, 0.24, 0.5], [0.47, 0.28, 0.4], [0.58, 0.76, 0.5], [0.55, 0.72, 0.36]]) k.coil(deckAt(t, s, 0.06), r, k.cordage(), 4);
    k.cannon(deckAt(0.80, 0.06, 0.05), [-0.25, 0.1, 1], gun, gold, 1.1);
    k.cannon(deckAt(0.80, 0.94, 0.05), [0.25, 0.1, 1], gun, gold, 1.1);
    for (let i = 0; i < 4; i++) { const p = deckAt(0.50 - i * 0.03, 0.5, 0.12); if (i === 0) k.seat(k.record(() => k.box([1.5, 0.14, 1.1], p, deck, [0, 0, 0], 0.1))); }

    // masts, crow's nest, junk sails
    const red = (seed, stencil = null) => ({ color: 0xd0473b, seed, seams: 1, stains: 0.35, edge: 0x7a2018, stencil });
    const masts = [
      { z: 2.2, h: 24, ch: 15.5, name: 'main junk', stencil: crest },
      { z: 6.4, h: 17, ch: 9.5, name: 'fore junk' },
      { z: 8.8, h: 14, ch: 6.5, name: 'jib junk' },
    ];
    const sails = masts.map((m, n) => {
      k.spar([0, 1.6, m.z], [0, m.h + 1, m.z - 0.6], 0.3 - n * 0.05, 0.14, spar);
      const sail = quadSail(k, {
        name: m.name, tack: [0, 3.4, m.z + 0.5 - (n ? 0 : 0)], head: [0, m.h - 0.5, m.z - 0.4],
        clew: [0, 4.6, m.z - m.ch * 0.62], peak: [0, m.h - 3.2, m.z - m.ch * 0.95],
        camber: 0.05, bellyDir: [1, 0, 0], nu: 10, nv: 12, battens: 6, battenK: 0.55, pins: { luff: 1, head: 0.7 }, slack: 1.025,
        mask: tatter({ seed: 111 + n, leech: 0.08, freq: 9, scallop: 0.16, battens: 6, holes: n === 0 ? [[0.62, 0.72, 0.035], [0.7, 0.45, 0.03]] : [] }),
        cloth: red(120 + n, m.stencil || null), sparMat: spar, sparR: 0.13, headSpar: true,
      });
      return sail;
    });
    k.spar([0, 19.5, 0.8], [0, 20.8, 0.7], 1.3, 1.1, plank);
    k.tube([[1.35, 20.9, 0.7], [0, 20.9, 2.05], [-1.35, 20.9, 0.7], [0, 20.9, -0.65], [1.35, 20.9, 0.7]], 0.09, teal, { closed: true });
    k.pennant([0, 25, 0.7], [0, 0.15, -1], 4.5, { color: 0xc0392e, stripe: 0xd0473b });
    // shroud ladders
    k.both((s) => {
      k.ratlines([0, 19.5, 0.8], [s * 3.5, 2.2, -0.4], [s * 3.5, 2.2, 2.8], 12);
      k.ratlines([0, 15, 6.1], [s * 3.3, 2.2, 5.3], [s * 3.1, 2.2, 7.2], 9);
    });
    k.rope([0, 25, 0.7], [0, 3.8, 18]);
    k.rope([0, 18, 6], { m: sails[0], i: sails[0].nu, j: sails[0].nv });

    // teal membrane oars: leading-edge spar, ribs fanning aft, scalloped trailing edge, slight camber
    // sun-faded, stained canvas (saturated teal at low mottle read as plastic)
    const oarCloth = { color: 0x5a988c, seed: 141, seams: 3, seamAxis: 'u', stains: 0.6, edge: 0x2a4a44, fade: 0.4, mottle: 0.34, streaks: 0.9, wear: 3, hem: 0.02, translucency: 0.2, sheen: 0x9aa89a };
    const oarRib = k.matte(0x50786f, 0.82);
    k.both((s) => {
      for (let n = 0; n < 4; n++) {
        const z0 = 4.5 - n * 3.6;
        k.lathe([[0, 0], [0.42, 0], [0.46, 0.3], [0.3, 1]], [s * 3.0, -2.5, z0], [s * 3.6, -3.1, z0], gun, 14);
        const pivot = [s * 3.3, -2.8, z0];
        fanFin(k, {
          name: `oar ${n}`, pivot, lead: [s * 0.32, -1, -0.1], trail: [s * 0.2, -0.55, -1], battens: 4, nv: 7, nu: 7,
          radius: (v) => 7.2 - 1.6 * v, camber: 0.05, bellyDir: [0, 0.2, -1],
          mask: tatter({ seed: 150 + n, scallop: 0.22, battens: 4, leech: 0.05 }),
          cloth: { ...oarCloth, seed: 151 + n }, sparMat: oarRib, sparR: 0.1, battenK: 0.62, interiorK: 0.05,
        });
      }
    });

    // stern: propeller housing, crescent tail fins, ventral prop
    k.spar([0, 3.2, -11.2], [0, 3.2, -14.4], 1.6, 1.3, iron);
    k.sphere(1.3, [0, 3.2, -14.4], gun, [1, 1, 0.5], 14);
    k.cone(0.4, 2.2, [0, 3.2, -14.8], [0, 0, -1], gun, 8);
    k.both((s) => k.box([0.12, 2.6, 0.2], [s * 1.62, 3.2, -12.0], teal));
    const finCloth = { color: 0xd0473b, seed: 130, seams: 1, stains: 0.3, edge: 0x7a2018, stripes: [{ v0: 0.15, v1: 0.3, color: 0xf2ece2 }] };
    fanFin(k, { name: 'tail fin upper', pivot: [0, 4.4, -13.4], lead: [0, 1, 0.15], trail: [0, 0.35, -1], battens: 4, nv: 8, nu: 8,
      radius: (v) => 7.5 - 2.5 * v, mask: tatter({ scallop: 0.2, battens: 4, leech: 0.04 }), cloth: finCloth, sparMat: spar, sparR: 0.1, battenK: 0.7, interiorK: 0.05 });
    fanFin(k, { name: 'tail fin lower', pivot: [0, 2.0, -13.4], lead: [0, -1, 0.1], trail: [0, -0.3, -1], battens: 4, nv: 8, nu: 8,
      radius: (v) => 6.5 - 2 * v, mask: tatter({ scallop: 0.2, battens: 4 }), cloth: { ...finCloth, seed: 131 }, sparMat: spar, sparR: 0.1, battenK: 0.7, interiorK: 0.05 });
    k.spar([0, -2.6, -8.5], [0, -2.6, -11.6], 0.3, 0.3, gun);
    for (let b = 0; b < 3; b++) { const a = (b / 3) * Math.PI * 2; k.box([0.25, 2.0, 0.5], [Math.cos(a) * 0.9, -2.6 + Math.sin(a) * 0.9, -11.6], gun, [0, 0, a + Math.PI / 2]); }
  },
};

import { wing, fanFin, customSail, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';

// Avian manta barge after ZiYuan Wang's "Airship Design I".
// Read: fat round fuselage wrapped in indigo/ochre tapestry, carved hook-beaked bird head with a
// yellow-green feather crest and ivory tusk, one enormous swept cream wing with a curved dark
// leading spar, a smaller dark far wing, a tall crescent sail over the bow, and a dark ventral fin
// with pale battens. Red feather tassels at the tips.
// woven tapestry print (round 16): a fine twill over the whole cloth, darker indigo panel stripes,
// and woven borders of stepped diamonds in ochre, oxblood and bone, as on the reference's envelope
const tapestry = (g, w, h) => {
  g.save();
  g.globalAlpha = 0.18; g.strokeStyle = '#0d1a3a'; g.lineWidth = 1.5;
  for (let d = -h; d < w; d += 6) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + h, h); g.stroke(); }
  g.globalAlpha = 0.35; g.fillStyle = '#121e44';
  for (let y = 0; y < h; y += h / 9) g.fillRect(0, y, w, h / 90);
  g.globalAlpha = 0.18; g.fillStyle = '#4a64b0';
  for (let y = h / 18; y < h; y += h / 9) g.fillRect(0, y, w, h / 36);
  g.globalAlpha = 1;
  const band = (y, bh) => {
    g.fillStyle = '#7a2a20'; g.fillRect(0, y, w, bh);
    g.fillStyle = '#b8903e'; g.fillRect(0, y + bh * 0.12, w, bh * 0.1); g.fillRect(0, y + bh * 0.78, w, bh * 0.1);
    const n = 24, dw = w / n;
    for (let k = 0; k < n; k++) {
      const cx = k * dw + dw / 2, cy = y + bh / 2, r = bh * 0.26;
      g.fillStyle = k % 2 ? '#d3c39c' : '#b8903e';
      g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.fill();
      g.fillStyle = '#2a1a14'; g.fillRect(cx - r * 0.2, cy - r * 0.2, r * 0.4, r * 0.4);
      g.fillStyle = '#d3c39c'; g.fillRect(k * dw, y + bh * 0.3, dw * 0.06, bh * 0.4);
    }
    const a0 = g.globalAlpha; g.globalAlpha = 0.22; g.strokeStyle = '#000'; for (let x = 0; x < w; x += 3) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + bh); g.stroke(); } g.globalAlpha = a0;
  };
  g.globalAlpha = 0.86; band(h * 0.27, h * 0.1); band(h * 0.66, h * 0.06); g.globalAlpha = 1;
  g.restore();
};

export default {
  id: 'manta',
  name: 'Kestrel Manta',
  archetype: 'Avian wind-barge',
  credit: 'after ZiYuan Wang',
  reference: '../references/Airship design I, ZiYuan Wang (1).jpeg',
  length: 22,
  com: [0, 0, 0],
  // v2 proportions (hull length L = 22 m): B/L 0.37 at the fat band, D/L 0.145 (keel -3.2 to waist
  // 0.4), A/f 9.8 measured over the dome + both wings, tallest rig 18.4 m = 0.84 L, mast rake 4° aft,
  // wing span 31.5 m = 1.43 L. Asymmetry: one enormous cream port wing against a small slate starboard
  // wing, one crescent sail standing to port of the centreline, crest fanned to starboard.
  view: { az: -58, el: 30, dist: 92, target: [-6, 1, -8] },
  // the bow and the port wingtip both sit outside the hull box, so the hero needs a wider frame
  hero: { k: 1.95, shift: [-1.2, 1.0, -3.2], az: -64, el: 17 },
  note: 'Avian tapestry wind-barge: one great cream wing, a carved raptor head.',
  sculpts: {
    // carved bird head: wooden skull cut into overlapping feather-scales, a bare-skin patch round the
    // eyes, a laterally pinched ivory hook beak with an open lower mandible, deep eye sockets
    head: () => {
      const wood = 0x6e4a2c, ivory = 0xd9c9a0, skin = 0x7c3a2a, dark = 0x1e140c, cere = 0xc4923a, horn = 0x8c7650;
      const pinch = (f, k) => (x, y, z) => f(x * k, y, z) / k;
      const eye = [1.62, 2.55, 12.05];
      let f = S.union(S.ellipsoid([0, 1.4, 10.4], [2.45, 2.3, 2.7]), S.ellipsoid([0, 2.2, 12.1], [1.7, 1.35, 1.9]), 0.9);
      f = S.union(f, S.mirrorX(S.cone([1.0, 3.45, 10.4], [0.85, 3.15, 13.0], 0.55, 0.3)), 0.5);
      // brow ridge over each eye, so the socket sits under a shelf instead of in a flat cheek
      f = S.union(f, S.mirrorX(S.strand([[1.2, 3.2, 11.3], [1.72, 3.08, 12.05], [1.7, 2.92, 12.65]], [0.24, 0.2, 0.08])), 0.22);
      // round 15: organic overlapping feather-scales (irregular size, tilt and lift, tips raking aft and
      // following the head's curvature) instead of a plated lattice: broad on the crown and nape, small
      // and tight toward the face, fading to bare skin around the eye and at the cere
      const coarse = S.featherScales({ size: 0.5, lift: 0.095, center: [0, 1.6], radius: 2.2, origin: 7.9, seed: 41, dir: -1, barbs: 0 });
      const fine = S.featherScales({ size: 0.27, lift: 0.055, center: [0, 1.8], radius: 1.6, origin: 8.05, seed: 43, dir: -1, barbs: 0 });
      const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const plumage = (x, y, z) => {
        const t = sstep(10.2, 11.7, z), er = Math.hypot(Math.abs(x) - eye[0], y - eye[1], z - eye[2]);
        const keep = (1 - sstep(12.45, 12.85, z)) * sstep(0.75, 1.15, er);
        return keep * (coarse(x, y, z) * (1 - t) + fine(x, y, z) * t);
      };
      f = S.displace(f, plumage);
      f = S.recolor(f, wood);
      // each scale darkens toward its buried root and lightens at its lifted tip, so the overlap reads
      f = S.paint(f, (x, y, z) => 0.6 * (1 + plumage(x, y, z) / 0.07), 0x3e2616);
      // cere: the fleshy waxed band at the base of the upper bill, with slit nostrils cut through it
      f = S.union(f, pinch(S.ellipsoid([0, 2.45, 12.85], [1.3, 1.18, 0.42], cere), 1.3), 0.16);
      f = S.subtract(f, S.mirrorX(S.ellipsoid([0.4, 2.78, 13.25], [0.07, 0.11, 0.24], dark)), 0.04);
      // gape: the dark commissure line running back from the bill corner toward the eye
      const gape = [[13.2, 1.3], [12.7, 1.5], [12.25, 1.75], [11.85, 2.0]].map(([z, y]) => { const h = S.probe(f, [3.5, y, z], [-1, 0, 0], 4); return h ? h.p : [1.4, y, z]; });
      f = S.subtract(f, S.mirrorX(S.strand(gape, [0.11, 0.09, 0.07, 0.03], dark)), 0.05);
      f = S.subtract(f, S.mirrorX(S.sphere(eye, 0.5, dark)), 0.12);
      // soft lids sculpted into the head: a thin shell round the eyeball, kept above (upper, hooded)
      // and below (lower) an almond opening, smooth-unioned so they blend into the cheek and brow
      const eC = [1.64, 2.556, 12.065], en = [0.93, 0.14, 0.33], eu = [-0.13, 0.99, -0.05];
      const lidShell = S.shell(S.sphere(eC, 0.535), 0.055);
      const along = (o, d) => (x, y, z) => (Math.abs(x) - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2];
      const upY = along(eC, eu), fwd = along(eC, en);
      const upper = S.intersect(S.intersect(lidShell, (x, y, z) => 0.1 - upY(x, y, z) + 0.12 * Math.max(0, -fwd(x, y, z)), 0.05), (x, y, z) => -0.15 - fwd(x, y, z), 0.05);
      const lower = S.intersect(S.intersect(lidShell, (x, y, z) => upY(x, y, z) + 0.2, 0.05), (x, y, z) => -0.15 - fwd(x, y, z), 0.05);
      f = S.union(f, S.mirrorX(S.recolor(S.union(upper, lower), skin)), 0.14);
      // bare facial skin: a deliberate soft-edged patch round the eye that runs forward to the gape,
      // mottled and darker at the lid margins, instead of a red band bleeding through the scales
      f = S.paint(f, (x, y, z) => {
        const ax = Math.abs(x), e = Math.hypot((ax - 1.5) / 0.9, (y - 2.45) / 0.72, (z - 12.25) / 1.0);
        return (1 - e) * 3.2 * (0.82 + 0.18 * S.noise3(x * 4, y * 4, z * 4, 9)) * (ax > 0.5 ? 1 : 0);
      }, skin);
      f = S.paint(f, (x, y, z) => { const d = Math.hypot(Math.abs(x) - eC[0], y - eC[1], z - eC[2]); return (1 - Math.abs(d - 0.56) / 0.05) * (fwd(x, y, z) > 0.2 ? 0.8 : 0); }, 0x3a1810);
      f = S.displace(f, S.hammered(0.008, 6, 8));
      return { sdf: f, bounds: [[-2.8, -1.2, 7.6], [2.8, 4.4, 18.4]], cell: 0.042, smooth: 2 };
    },
    // the bill is its own sculpt so it can take a keratin material: laterally pinched upper bill with
    // a culmen ridge and a hooked tip, an open lower mandible, slit nostrils, fine growth ridges
    // running parallel to the base, and a tip that darkens from ivory to old horn
    beak: () => {
      const ivory = 0xd9c9a0, horn = 0x4a3a26, dark = 0x1e140c;
      const pinch = (f, k) => (x, y, z) => f(x * k, y, z) / k;
      const upper = pinch(S.strand([[0, 2.6, 12.8], [0, 2.6, 14.4], [0, 2.15, 15.7], [0, 1.25, 16.45], [0, 0.35, 16.5], [0, -0.25, 16.05]], [1.0, 0.78, 0.52, 0.32, 0.16, 0.03], ivory, 0.15), 1.6);
      const culmen = pinch(S.strand([[0, 3.5, 13.1], [0, 3.32, 14.4], [0, 2.68, 15.65], [0, 1.6, 16.4]], [0.15, 0.12, 0.09, 0.04], ivory), 1.6);
      const lower = pinch(S.strand([[0, 0.6, 12.7], [0, 0.45, 14.2], [0, 0.6, 15.2], [0, 0.8, 15.6]], [0.8, 0.55, 0.25, 0.04], ivory, 0.12), 1.5);
      let f = S.union(S.union(upper, culmen, 0.18), lower, 0.1);
      // growth lines: faint, irregularly spaced, strongest near the base and worn smooth toward the tip
      f = S.displace(f, (x, y, z) => {
        const t = (z - 12.8) + 0.3 * (y - 1.5) + 0.07 * Math.sin(y * 5.1 + x * 9) + 0.04 * Math.sin(y * 13.7 - z * 3), ph = t / 0.17 + 0.7 * Math.sin(t * 6.1) + 0.3 * Math.sin(t * 15.3);
        return 0.0025 * (0.6 + 0.4 * Math.sin(t * 23 + y * 4)) * Math.sin(2 * Math.PI * ph) * Math.min(1, Math.max(0, (z - 12.9) * 2)) * Math.max(0, 1 - (z - 14.6) / 1.4);
      });
      f = S.paint(f, (x, y, z) => (z - 15.3) * 1.5 + (1.4 - y) * 0.35, horn);
      f = S.subtract(f, S.mirrorX(S.ellipsoid([0.4, 2.78, 13.25], [0.07, 0.11, 0.24], dark)), 0.04);
      f = S.subtract(f, S.ellipsoid([0, 1.35, 14.6], [0.42, 0.3, 1.4], dark), 0.1);
      return { sdf: f, bounds: [[-0.9, -0.6, 12.3], [0.9, 3.9, 16.9]], cell: 0.03, smooth: 1 };
    },
  },
  build(k, THREE) {
    const dark = k.wood(0x2c2a3a, { seed: 41, planks: 8, tar: 0.2 });
    const tap = k.cloth({ color: 0x3a5390, seed: 42, seams: 1, stains: 0.42, stencil: tapestry, edge: 0x22305a });
    tap.side = THREE.DoubleSide; tap.alphaTest = 0; tap.emissiveIntensity = 0.04;
    const bone = k.matte(0xe7dcc2, 0.6);
    const beak = k.matte(0xc9b48a, 0.55);
    const headWood = k.wood(0x6a4a2e, { seed: 43 });
    const red = k.matte(0xa3281e, 0.7);
    const gold = k.matte(0xd2b13a, 0.6);
    const green = k.matte(0x9ab53a, 0.7);
    const spar = k.wood(0x3a2416, { seed: 44 });

    // lower hull and the tapestry-wrapped dome
    const LOWER = k.hull({
      mat: dark, plank: 3, keel: spar, rivets: { s: [0.12], spacing: 0.7, r: 0.07, mat: gold }, strakes: 7, lap: 0.07, crown: 0.04, seed: 6,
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
    const DOME = k.hull({
      mat: tap, closeTop: true, plank: 6, obstacle: false, seams: 0, ring: 120, segs: 200,
      stations: [
        { z: -10.6, hw: 0.35, top: 0.8, bot: 0.25 },
        { z: -6, hw: 3.0, top: 3.0, bot: 0.2, wall: 0.7 },
        { z: 0, hw: 4.05, top: 4.0, bot: 0.1, wall: 0.62 },
        { z: 6, hw: 3.5, top: 3.4, bot: 0.1, wall: 0.7 },
        { z: 10.4, hw: 1.5, top: 1.8, bot: 0.3 },
      ],
    });
    // round 15: a tensioned, lacquered canvas envelope over ribs (it read as a plush cushion). The
    // canvas sags a little between ribs and carries tension wrinkles that fan out from each rib; the
    // ribs are brass hoops alternating with lacquered bone battens
    const ribT = Array.from({ length: 9 }, (_, i) => 0.12 + i * 0.095), ribZ = ribT.map((t) => DOME.at(t, 0.25).z);
    const sag = (z, phi) => {
      const j = ribZ.findIndex((rz, n) => n < ribZ.length - 1 && z >= rz && z < ribZ[n + 1]);
      if (j < 0) return 0;
      const u = (z - ribZ[j]) / (ribZ[j + 1] - ribZ[j]), b = Math.sin(Math.PI * u);
      return 0.045 * b + 0.012 * Math.sin(phi * 16 + (u - 0.5) * 6 * (j & 1 ? 1 : -1)) * Math.pow(b, 0.5) * (0.6 + 0.4 * Math.sin(phi * 3.1 + j));
    };
    const phiOf = (p) => Math.atan2(p.y - 1.8, p.x);
    {
      const g = DOME.shell.geometry, P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); v.addScaledVector(n, -sag(v.z, phiOf(v))); P.setXYZ(i, v.x, v.y, v.z); }
      // own UVs: the hull's plank UVs squeeze the print into a sliver; map length → u and the
      // section angle (mirrored, so both flanks match) → v, so the woven borders run along each flank
      const UV = g.attributes.uv;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); UV.setXY(i, Math.min(1, Math.max(0, (v.z + 10.8) / 21.4)), (Math.atan2(v.y - 1.8, Math.abs(v.x)) + Math.PI / 2) / Math.PI); }
      UV.needsUpdate = true;
      P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
    }
    const onDome = (t, sr) => { const p = DOME.at(t, sr); return p && p.addScaledVector(DOME.normalAt(t, sr), -sag(p.z, phiOf(p))); };
    tap.roughness = 0.86; tap.clearcoat = 0.22; tap.clearcoatRoughness = 0.12; tap.sheen = 0.2; tap.normalScale.set(0.3, 0.3); tap.shadowSide = THREE.BackSide; if (tap.userData.translucency) tap.userData.translucency.value = 0.05;
    const ochre = k.brass(0x9a7436);
    const boneBand = k.matte(0xcdb88e, 0.42, { metalness: 0.05 });
    for (let i = 0; i < 9; i++) k.bandOn(DOME, ribT[i], i % 2 ? 0.06 : 0.1, i % 2 ? boneBand : ochre, 0.02, 0.98, 26);
    // a woven fringe hanging free off the red waist rope (hung on the envelope it lay flat on the
    // canvas and z-fought into dark streaks)
    k.both((s) => {
      const rope = new THREE.CatmullRomCurve3([[s * 0.5, 0.5, -9.8], [s * 3.1, 0.45, -6], [s * 4.1, 0.4, 0], [s * 3.5, 0.4, 6], [s * 1.4, 0.4, 9.8]].map((p) => new THREE.Vector3(...p)));
      for (let i = 0; i < 16; i++) {
        const p = rope.getPointAt(0.2 + i * 0.04);
        k.pennant([p.x + s * 0.04, p.y - 0.1, p.z], [s * 0.35, -1, -0.25], 0.85 + (i % 3) * 0.12, { color: i % 2 ? 0xc79a3c : 0xd8c39a, stripe: 0x2f4c9e, nu: 5 });
      }
    });
    for (const [t2, s3] of [[0.62, 0.9], [0.62, 0.1]]) { const p = onDome(t2, s3); if (p) k.pennant([p.x, p.y + 0.1, p.z], [0, -0.5, -1], 2.2, { color: 0xa3281e, stripe: 0xd2b13a, nu: 8 }); }
    k.both((s) => k.tube([[s * 0.5, 0.5, -9.8], [s * 3.1, 0.45, -6], [s * 4.1, 0.4, 0], [s * 3.5, 0.4, 6], [s * 1.4, 0.4, 9.8]], 0.12, red));
    k.both((s) => k.tube([[s * 0.4, 0.95, -9.4], [s * 2.0, 3.3, -3], [s * 2.2, 3.6, 3], [s * 1.0, 2.0, 9.2]], 0.07, ochre));

    // v2 detail density: a row of glazed ports along the lower hull each side (a flat dark disc reads
    // as a hole, a pane catches the sky), two hull lanterns hung off the waist rope, and a boarding
    // ladder lashed under the port waist so the hull reads at close range
    k.both((s) => {
      for (let i = 0; i < 5; i++) {
        const t = 0.1 + i * 0.17;
        const p = LOWER.at(t, s > 0 ? 0.28 : 0.72);
        if (!p) continue;
        const n = LOWER.normalAt(t, s > 0 ? 0.28 : 0.72);
        k.porthole(p, n, 0.2, 0x1a1208, { rim: ochre, glass: true, glow: 1.1 });
      }
      const lp = LOWER.at(0.82, s > 0 ? 0.36 : 0.64);
      if (lp) k.lantern(lp.add(new THREE.Vector3(s * 0.35, 0.35, 0)), ochre, 0xc8721e, 0.55, true, 1.3);
      // boarding ladder: two rails and four rungs, lashed at the waist
      const base = LOWER.at(0.34, s > 0 ? 0.3 : 0.7);
      if (base) {
        const top = base.clone().add(new THREE.Vector3(s * 0.1, 1.5, 0));
        k.tube([base, top], 0.045, spar);
        k.tube([base.clone().add(new THREE.Vector3(0, 0, -0.5)), top.clone().add(new THREE.Vector3(0, 0, -0.5))], 0.045, spar);
        for (let r = 1; r < 4; r++) {
          const y = base.y + (1.5 * r) / 4;
          k.tube([[base.x, y, base.z - 0.5], [base.x, y, base.z]], 0.028, spar);
        }
      }
    });

    // carved bird head (baked SDF sculpt), gold-ringed eyes, and a crest of solid tapered feathers
    k.sculpt('head', k.sculptMat(0.62, 0.05));
    k.sculpt('beak', k.hornMat());
    k.both((s) => {
      const n = new THREE.Vector3(s, 0.15, 0.35).normalize();
      k.organicEye([s * 1.64, 2.556, 12.065], n, 0.45, { iris: 0xb07a22, lidMat: false, glow: 0.3, seed: 7, sink: 0.35 }); // wet raptor eye under lids sculpted into the head
    });
    // crest: vane-and-quill feathers fanned over the crown, alternating green and gold, with a red
    // undercoat of shorter feathers so the crest has depth
    const featherMat = (c) => k.matte(c, 0.72, { vertexColors: true, side: THREE.DoubleSide });
    // muted, dusty plumage (the reference reads olive, straw and oxblood, not saturated ribbons)
    const fGreen = featherMat(0x7d8a4e), fGold = featherMat(0xb39a5c), fRed = featherMat(0x7e3328);
    for (let a = 0; a < 9; a++) {
      const t = (a / 8 - 0.5) * 1.9, L = 2.7 + 1.1 * Math.cos(t * 0.9);
      const root = [Math.sin(t) * 1.05, 3.45 + Math.cos(t) * 0.3, 10.4 + Math.cos(t) * 0.5];
      const tip = [root[0] + Math.sin(t) * L * 0.6, root[1] + L * 0.72, root[2] - L * 0.6];
      const mid = [root[0] + (tip[0] - root[0]) * 0.45 + Math.sin(t) * 0.25, root[1] + (tip[1] - root[1]) * 0.6, root[2] + (tip[2] - root[2]) * 0.4];
      k.feather([root, mid, tip], { width: 0.3 + 0.06 * Math.cos(t), mat: a % 2 ? fGold : fGreen, quillMat: bone, seed: 50 + a, splits: 2, taper: 1.4 });
      if (a % 2 === 0) {
        const tip2 = [root[0] + Math.sin(t) * L * 0.4, root[1] + L * 0.45, root[2] - L * 0.55];
        k.feather([[root[0], root[1] - 0.1, root[2] + 0.1], [(root[0] + tip2[0]) / 2, (root[1] + tip2[1]) / 2 + 0.1, (root[2] + tip2[2]) / 2], tip2], { width: 0.22, mat: fRed, seed: 80 + a, splits: 1, taper: 1.4 });
      }
    }
    // tapered curved whiskers instead of bent cylinders
    k.tendril([k.onSurface([0.9, -1.6, 9.2], [0, 1, 0], 2).add(new THREE.Vector3(0, 0.06, 0)), [1.9, -3.0, 12.5], [1.7, -3.4, 17.5], [0.7, -2.4, 21.8]], 0.26, 0.03, bone, { segs: 30, radial: 8, taper: 1.3 });
    k.tendril([k.onSurface([-0.9, -1.7, 9.0], [0, 1, 0], 2).add(new THREE.Vector3(0, 0.06, 0)), [-1.6, -3.2, 12.0], [-1.3, -3.6, 15.8], [-0.6, -3.0, 18.4]], 0.22, 0.025, bone, { segs: 26, radial: 8, taper: 1.3 });

    // body/wing fairing: a shoulder fillet so the dome blends into the wing root instead of perching on it
    k.loft({ mat: tap, closeTop: true, ring: 24, segs: 24, stations: [
      { z: 3.2, hw: 2.6, top: 1.4, bot: -1.6, wall: 0.6 }, { z: 0.5, hw: 3.6, top: 2.2, bot: -2.4, wall: 0.65 }, { z: -3.0, hw: 3.2, top: 1.8, bot: -2.0, wall: 0.7 }, { z: -7.5, hw: 1.6, top: 0.9, bot: -1.0, wall: 0.8 }] });

    // the great swept port wing and the smaller dark starboard wing
    const cream = { color: 0xe6e0d0, seed: 45, seams: 9, seamAxis: 'u', stains: 0.3, edge: 0x3d3324,
      stripes: [{ v0: 0.0, v1: 0.03, color: 0x3a4c8e }] };
    const big = wing(k, {
      name: 'port wing', rootLE: [-4.0, 0.9, 4.5], tipLE: [-19.5, -2.2, -24], rootTE: [-3.4, 0.1, -7.5], tipTE: [-18.8, -2.5, -26.5],
      curve: [-6.0, 1.9, 3.4], flex: 0.28, nu: 8, nv: 20, battens: 6, battenK: 0.3, slack: 1.03,
      mask: tatter({ seed: 13, leech: 0.08, freq: 12 }), cloth: cream, sparMat: spar, sparR: 0.26,
    });
    const slate = { color: 0x4c5a6c, seed: 46, seams: 6, seamAxis: 'u', stains: 0.2, edge: 0x2a3038 };
    wing(k, {
      name: 'starboard wing', rootLE: [3.4, 2.4, 3], tipLE: [12, 7.5, -15], rootTE: [3.2, 1.6, -6], tipTE: [11.8, 7.2, -16.5],
      curve: [2.0, 1.0, 1.0], flex: 0.3, nu: 6, nv: 12, battens: 6, battenK: 0.3,
      mask: tatter({ seed: 15, leech: 0.1 }), cloth: slate, sparMat: spar, sparR: 0.2,
    });

    // crescent sail over the bow on a curved mast
    const luff = (v) => [0, 3.5 + 15 * v, 7.5 + 5.5 * Math.sin(Math.PI * v * 0.95) - 6 * v];
    const leech = (v) => [0, 3.8 + 13.6 * v, 1.5 - 1.0 * v];
    const crescent = customSail(k, {
      name: 'crescent sail', nu: 9, nv: 14, pins: { luff: 1, foot: 0.4 }, slack: 1.03,
      mask: tatter({ seed: 17, leech: 0.04 }),
      cloth: { color: 0xdcd3c0, seed: 47, seams: 8, seamAxis: 'v', stains: 0.25, edge: 0x5a3a24, translucency: 0.28 },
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
    k.pennant([-19.5, -2.2, -24], [-0.3, 0.2, -1], 3.4, feather);
    k.pennant([12, 7.5, -15], [0.2, 0.4, -1], 2.6, feather);
    k.pennant([0, 18.4, 2.3], [0, 0.4, -1], 3.2, { color: 0xd88a2a, stripe: 0x6b2a1a });
    for (let t = 0.2; t < 0.95; t += 0.15) {
      const j = Math.round(t * big.nv);
      k.rope({ m: big, i: 0, j }, [-3.8, 3.0, -1.5], { color: 0x4a3a2a });
    }
    k.rope([0, 18.4, 2.3], k.onSurface([-5, 2.8, -4], [1, 0, 0], 3));
    k.rope([0, 18.4, 2.3], { m: big, i: 0, j: big.nv });
    k.rope({ m: crescent, i: 0, j: crescent.nv }, k.onSurface([0, 5, 15.2], [0, -1, 0], 4)); // forestay made fast on the beak ridge
  },
};

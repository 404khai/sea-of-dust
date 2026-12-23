import { wing, fanFin, tatter } from '../engine/sails.js';

// Single-seat crimson bat-wing glider after the reference plate.
// Read: one slim needle-nosed grey pod, a single-seat cockpit tub under a wraparound bubble canopy,
// four crimson bat wings — a spiked upper pair raked up and back, a huge drooping lower pair — on
// brass-and-iron outrigger booms, with wing-root pods carrying their own little screens.
// Cockpit read (grey industrial sheet, brass and timber trim): bucket seat in red and cream vertical
// stripes with ribbed bolsters and a padded headroll, a wide dash of round analogue gauges, two CRT
// housings, a toggle bank, a row of chunky knobs and two throttle levers, a floor tunnel with vents,
// a footwell with pedals and a handbrake lever — all modelled, so it reads through the canopy.

const V3 = (THREE, a) => new THREE.Vector3(a[0], a[1], a[2]);

export default {
  id: 'glider',
  name: 'Crimson Glider',
  archetype: 'Bat-wing glider',
  credit: 'after the crimson bat-wing plate',
  reference: '../references/Crimson Batwing glider.jpeg',
  length: 16,
  com: [0, 0, 0],
  view: { az: -62, el: 10, dist: 48, target: [0, 0.5, 0] },
  hero: { k: 1.95, shift: [0, -2.2, 0] },
  calibration: { heelRad: 0.2 },
  build(k, THREE) {
    const grey = k.metal(0x7c7a74, { roughness: 0.5, metalness: 0.55 });
    const greyDark = k.metal(0x55534d, { roughness: 0.52, metalness: 0.6 });
    const brass = k.brass(0xb28a46);
    const red = k.matte(0xa2331f, 0.62, { metalness: 0.15 });
    const redDark = k.matte(0x6e2114, 0.7);
    const cream = k.matte(0xd6c8a8, 0.85);
    const wood = k.wood(0x7a5230, { seed: 31, planks: 8 });
    const leather = k.matte(0x3a2a1e, 0.78);
    const iron = k.metal(0x3c3934, { roughness: 0.55, metalness: 0.7 });
    const glowAmber = k.glow(0xffa53a, 1.1);
    const glowTeal = k.glow(0x63e0c0, 0.9);
    const glass = k.track(new THREE.MeshPhysicalMaterial({ color: 0x6f9099, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, side: THREE.DoubleSide }));

    // ---- fuselage: a slim pod, planked in panels, needle nose, thin tail boom
    const H = k.hull({
      mat: grey, plank: 2.4, strakes: 5, lap: 0.05, crown: 0.02, tumble: 0.1, sheer: [0.08, 0.1],
      keel: redDark, seams: 1.8, seamDepth: 0.03, seed: 12, closeTop: true,
      wales: [{ s: 0.16, r: 0.05, mat: red }, { s: 0.34, r: 0.035, mat: brass, t0: 0.1, t1: 0.9 }],
      rivets: { s: [0.16, 0.3], spacing: 0.42, r: 0.035, mat: brass },
      weatherOpts: { dust: 0.35, grime: 0.45, rust: 0.2 },
      stations: [
        { z: -7.4, hw: 0.12, top: 0.28, bot: 0.06 },
        { z: -5.8, hw: 0.34, top: 0.52, bot: -0.26 },
        { z: -3.0, hw: 0.58, top: 0.74, bot: -0.5 },
        { z: 0.5, hw: 0.92, top: 0.95, bot: -0.66, vee: 0.9 },
        { z: 2.8, hw: 0.86, top: 0.9, bot: -0.52, vee: 0.9 },
        { z: 4.8, hw: 0.52, top: 0.66, bot: -0.24 },
        { z: 6.4, hw: 0.18, top: 0.34, bot: 0.06 },
      ],
    });

    // needle nose spar and barbs, tail boom with a fin and a stabiliser
    k.spar([0, 0.5, 5.7], [0, 0.7, 13.6], 0.16, 0.02, iron);
    k.both((s) => {
      k.spar([s * 0.18, 0.58, 6.1], [s * 1.5, 0.92, 9.4], 0.055, 0.012, iron);
      k.fin({ root: [s * 0.2, 0.55, 6.2], tip: [s * 1.05, 0.36, 7.1], dir: [0, -0.2, 1], chord: [0.7, 0.12], thick: 0.045, tipRound: 0.2, nu: 8, nv: 6, mat: red });
      k.fin({ root: [s * 0.12, 0.42, -6.6], tip: [s * 1.5, 0.52, -7.6], dir: [0, 0.1, 1], chord: [0.75, 0.16], thick: 0.05, tipRound: 0.25, nu: 8, nv: 6, mat: greyDark });
    });
    k.fin({ root: [0, 0.3, -6.6], tip: [0, 1.55, -7.4], dir: [0, 0.15, -1], chord: [0.9, 0.3], thick: 0.06, tipRound: 0.2, nu: 8, nv: 8, mat: greyDark });
    k.lathe([[0, 0], [0.16, 0], [0.19, 0.6], [0.1, 1.0], [0, 1.0]], [0, 0.66, 6.1], [0, 0.66, 6.4], brass, 14);

    // painted red cheat line down each flank, brass trim strip above it
    k.both((s) => k.strakeOn(H, s > 0 ? 0.2 : 0.8, 0.035, red, { t0: 0.12, t1: 0.86, lift: 0.4 }));

    // ---- cockpit tub: coaming, floor tunnel, seat, dash, levers
    const rimY = 1.0, zSeat = 0.55, zDash = 2.0;
    const floorY = k.onSurface([0, rimY + 0.2, zSeat + 0.4], [0, -1, 0], 0.6).y;
    // coaming ring (the low sill) and its brass cap rail
    const domY = rimY - 0.01, domZ = zSeat + 0.78, RX = 0.9, RY = 1.06, RZ = 1.86;
    const ring = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ring.push([Math.cos(a) * RX * 0.99, domY, domZ + Math.sin(a) * RZ * 0.99]);
    }
    k.tube(ring, 0.075, greyDark, { segs: 64, radial: 7, closed: true });
    k.tube(ring.map((p) => [p[0] * 1.0, p[1] + 0.05, p[2]]), 0.028, brass, { segs: 64, radial: 5, closed: true });

    // floor tunnel with vent slats and the footwell pedals
    k.box([0.28, 0.12, 1.05], [0, rimY - 0.02, 1.75], greyDark, [0, 0, 0], 0.06);
    for (let i = 0; i < 5; i++) k.box([0.22, 0.022, 0.035], [0, rimY + 0.05, 1.45 + i * 0.1], iron, [0, 0, 0], 0.3);
    k.both((s) => {
      k.box([0.2, 0.05, 0.26], [s * 0.28, rimY - 0.03, 2.42], iron, [0.42, s * 0.12, 0], 0.1);
      k.box([0.19, 0.035, 0.23], [s * 0.28, rimY + 0.02, 2.36], greyDark, [0.42, s * 0.12, 0], 0.1);
    });

    // bucket seat: plinth, cushion, striped back, ribbed bolsters, headroll, straps
    k.lathe([[0, 0], [0.24, 0], [0.2, 0.7], [0.12, 1.0], [0, 1.0]], [0, rimY - 0.06, zSeat + 0.3], [0, rimY + 0.12, zSeat + 0.3], iron, 12);
    k.box([0.66, 0.16, 0.62], [0, rimY + 0.16, zSeat + 0.32], leather, [-0.06, 0, 0], 0.2);
    k.mesh(new THREE.CapsuleGeometry(0.085, 0.66, 6, 10), leather, { pos: [0, rimY + 0.55, zSeat - 0.02], rot: [-0.2, 0, 0] });
    for (let i = -2; i <= 2; i++) {
      k.box([0.115, 0.7, 0.05], [i * 0.125, rimY + 0.55, zSeat + 0.055], i % 2 === 0 ? red : cream, [-0.2, 0, 0], 0.15);
    }
    k.both((s) => {
      k.mesh(new THREE.CapsuleGeometry(0.075, 0.62, 6, 10), i(s), { pos: [s * 0.315, rimY + 0.5, zSeat + 0.02], rot: [-0.2, 0, 0] });
      for (let i = 0; i < 4; i++) k.mesh(new THREE.TorusGeometry(0.072, 0.018, 5, 12), redDark, { pos: [s * 0.315, rimY + 0.24 + i * 0.18, zSeat + 0.02 + i * 0.035], rot: [Math.PI / 2 - 0.2, 0, 0] });
    });
    function i(s) { return s > 0 ? leather : leather; }
    k.mesh(new THREE.CapsuleGeometry(0.075, 0.34, 6, 10), cream, { pos: [0, rimY + 0.8, zSeat - 0.1], rot: [0, 0, Math.PI / 2] });
    k.both((s) => k.box([0.055, 0.5, 0.025], [s * 0.13, rimY + 0.6, zSeat + 0.1], k.matte(0x8a7452, 0.8), [-0.2, 0, s * 0.12], 0.2));

    // dash: panel, hood, brass lip, timber strip, gauges, screens, toggles, knobs, throttles
    k.box([1.36, 0.62, 0.2], [0, rimY + 0.42, zDash], greyDark, [0, 0, 0], 0.05);
    k.box([1.4, 0.06, 0.28], [0, rimY + 0.75, zDash + 0.03], brass, [0.1, 0, 0], 0.3);
    k.box([1.3, 0.12, 0.1], [0, rimY + 0.14, zDash - 0.08], wood, [0, 0, 0], 0.2);
    const faceZ = zDash - 0.11;
    const gauge = (x, y, r, glow, needle = 0.9) => {
      k.mesh(new THREE.CylinderGeometry(r, r, 0.03, 20), k.matte(0x1a1a17, 0.45), { pos: [x, y, faceZ], rot: [Math.PI / 2, 0, 0] });
      k.mesh(new THREE.TorusGeometry(r * 0.94, r * 0.16, 6, 20), brass, { pos: [x, y, faceZ - 0.015] });
      k.mesh(new THREE.CircleGeometry(r * 0.8, 20), glow, { pos: [x, y, faceZ - 0.02] });
      k.box([0.008, r * 0.72, 0.008], [x, y + r * 0.28, faceZ - 0.03], k.matte(0x101010, 0.5), [0, 0, needle], 0.1);
    };
    gauge(-0.44, rimY + 0.56, 0.085, glowTeal, 0.8);
    gauge(-0.2, rimY + 0.58, 0.1, glowAmber, -0.5);
    gauge(0.06, rimY + 0.56, 0.075, glowAmber, 0.3);
    gauge(0.3, rimY + 0.585, 0.095, glowTeal, 1.2);
    gauge(0.54, rimY + 0.56, 0.07, glowAmber, -1.1);
    // two CRT screens in housings on the dash top, canted toward the pilot
    k.both((s) => {
      k.box([0.34, 0.2, 0.12], [s * 0.33, rimY + 0.72, zDash + 0.03], greyDark, [-0.3, 0, 0], 0.12);
      k.pane([s * 0.33, rimY + 0.72, zDash - 0.04], [0, 0.3, -1], 0.24, 0.13, s > 0 ? 0x74e6c4 : 0x9ad2ff, brass, { mullions: false });
    });
    // toggle bank with red and amber lamps
    k.box([0.26, 0.18, 0.04], [-0.52, rimY + 0.3, faceZ + 0.01], iron, [0, 0, 0], 0.1);
    for (let i = 0; i < 6; i++) {
      k.mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.06, 8), brass, { pos: [-0.62 + (i % 3) * 0.1, rimY + 0.34 - Math.floor(i / 3) * 0.07, faceZ - 0.05], rot: [1.9, 0, 0] });
    }
    k.sphere(0.02, [-0.62, rimY + 0.23, faceZ - 0.03], k.glow(0xd8321e, 1.2));
    k.sphere(0.02, [-0.52, rimY + 0.23, faceZ - 0.03], k.glow(0xf0a018, 1.2));
    k.sphere(0.02, [-0.42, rimY + 0.23, faceZ - 0.03], k.glow(0x5fd07a, 1.0));
    // chunky knob row
    for (let i = 0; i < 5; i++) {
      k.mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.05, 12), brass, { pos: [-0.42 + i * 0.16, rimY + 0.24, faceZ - 0.04], rot: [Math.PI / 2, 0, 0] });
    }
    // two throttle levers on a quadrant beside the right knee
    k.box([0.12, 0.1, 0.34], [0.58, rimY + 0.26, zDash - 0.24], iron, [0, 0, 0], 0.12);
    for (const [dx, ang] of [[-0.03, 0.42], [0.03, -0.22]]) {
      const ly = rimY + 0.42, lz = zDash - 0.32;
      k.mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), iron, { pos: [0.58 + dx, ly, lz], rot: [ang, 0, 0] });
      k.sphere(0.038, [0.58 + dx, ly + Math.cos(ang) * 0.155, lz + Math.sin(ang) * 0.155], red);
    }
    // handbrake lever beside the left hip
    k.box([0.12, 0.1, 0.2], [-0.32, floorY - 0.01, zSeat + 0.55], iron, [0, 0, 0], 0.14);
    k.mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 8), brass, { pos: [-0.33, floorY + 0.13, zSeat + 0.6], rot: [0.55, 0, 0.12] });
    k.mesh(new THREE.CapsuleGeometry(0.036, 0.09, 4, 8), redDark, { pos: [-0.35, floorY + 0.28, zSeat + 0.69], rot: [0.55, 0, 0.12] });
    // side console with a lever, wired bundle along the floor
    k.both((s) => {
      k.box([0.12, 0.12, 0.56], s > 0 ? [0.64, floorY - 0.02, zSeat + 0.62] : [-0.64, floorY - 0.02, zSeat + 0.62], wood, [0, 0, 0], 0.15);
      k.mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 8), iron, { pos: [s * 0.64, floorY + 0.1, zSeat + 0.5], rot: [0.4, 0, 0] });
      k.sphere(0.028, [s * 0.64, floorY + 0.182, zSeat + 0.539], brass);
      k.tube([[s * 0.6, floorY - 0.06, zDash - 0.1], [s * 0.55, floorY - 0.02, zSeat + 0.3], [s * 0.5, floorY - 0.05, zSeat - 0.2]], 0.028, k.cordage(), { segs: 18, radial: 5 });
    });

    // ---- wraparound bubble canopy: glass shell, arched frames, sill rail
    k.mesh(new THREE.SphereGeometry(1, 40, 22, 0, Math.PI * 2, 0, Math.PI / 2), glass, { pos: [0, domY, domZ], scale: [RX, RY, RZ] });
    const arch = (dz, mat, r) => {
      const f = Math.sqrt(Math.max(0.02, 1 - (dz / RZ) ** 2)), pts = [];
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI * (i / 16);
        pts.push([Math.cos(a) * RX * f, domY + Math.sin(a) * RY * f, domZ + dz]);
      }
      k.tube(pts, r, mat, { segs: 32, radial: 5 });
    };
    arch(-1.35, brass, 0.032); arch(-0.25, greyDark, 0.045); arch(0.85, brass, 0.032); arch(1.5, greyDark, 0.03);
    const spine = [];
    for (let i = 0; i <= 16; i++) {
      const dz = -RZ * 0.95 + (i / 16) * RZ * 1.9;
      spine.push([0, domY + RY * Math.sqrt(Math.max(0.02, 1 - (dz / RZ) ** 2)), domZ + dz]);
    }
    k.tube(spine, 0.04, greyDark, { segs: 30, radial: 5 });

    // ---- wings: spiked upper bat wings, huge drooping lower pair, outrigger booms and side pods
    const cloth = (seed) => ({ color: 0x9a231a, seed, seams: 6, seamAxis: 'v', stains: 0.3, mottle: 0.12, streaks: 0.5, wear: 2, fade: 0.02, edge: 0x2e0a06, translucency: 0.1, stitch: 'rgba(210,190,160,0.35)' });
    const upper = {}, lower = {};
    k.both((s) => {
      const A = [s * 0.6, 1.42, 0.5], B = [s * 9.2, 3.1, -3.2], D = [s * 0.6, 1.28, -2.1], C = [s * 8.3, 2.85, -7.4];
      k.spar([s * 0.4, 1.3, -0.2], [s * 0.6, 1.45, 0.7], 0.09, 0.07, iron);
      k.box([0.2, 0.16, 0.5], [s * 0.5, 1.38, -0.4], greyDark, [0, 0, 0], 0.2);
      upper[s] = wing(k, {
        name: s > 0 ? 'starboard upper wing' : 'port upper wing',
        rootLE: A, tipLE: B, rootTE: D, tipTE: C, curve: [0, 0.45, 0], flex: 0.3, nu: 7, nv: 12, battens: 4, battenK: 0.4,
        mask: tatter({ scallop: 0.045, battens: 4, leech: 0, seed: 5 }), cloth: cloth(3 + s), sparMat: iron, sparR: 0.055, slack: 1.02,
      });
      // long finger spikes running out past the sail's edges
      const le = (v) => [s * (0.6 + (9.2 - 0.6) * v), 1.42 + (3.1 - 1.42) * v + 0.45 * 4 * v * (1 - v), 0.5 + (-3.2 - 0.5) * v];
      for (const [v, len] of [[0.42, 3.4], [0.68, 3.0], [0.94, 2.6]]) {
        const p = le(v), d = [s * 0.55, 0.45, -0.72];
        k.spar(p, [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len], 0.055, 0.008, iron);
      }
      const A2 = [s * 0.82, 0.28, 2.0], B2 = [s * 7.6, -8.6, 1.0], D2 = [s * 0.82, 0.1, -2.6], C2 = [s * 7.2, -8.2, -0.2];
      lower[s] = wing(k, {
        name: s > 0 ? 'starboard wing' : 'port wing',
        rootLE: A2, tipLE: B2, rootTE: D2, tipTE: C2, curve: [s * 0.8, -1.4, 0], flex: 0.32, nu: 8, nv: 13, battens: 4, battenK: 0.4,
        mask: tatter({ scallop: 0.035, battens: 4, leech: 0, seed: 9 }), cloth: cloth(11 + s), sparMat: iron, sparR: 0.065, slack: 1.025,
      });
      // outrigger boom from the hull down and forward to the lower wing root, and a wire back to the keel
      k.spar(k.onSurface([s * 0.7, 0.1, 1.5], [s, -0.2, 0], 0.6), [s * 1.35, -1.2, 3.1], 0.07, 0.05, iron);
      k.spar([s * 1.35, -1.2, 3.1], [s * 1.0, 0.35, -0.4], 0.05, 0.04, iron);
      // wing-root pod with its own little screen, and a brass fairing
      const pod = k.loft({
        mat: brass, offset: [s * 1.02, 0.2, 1.45], ring: 20, segs: 24,
        stations: [{ z: -0.85, hw: 0.1, top: 0.14, bot: -0.12 }, { z: -0.4, hw: 0.28, top: 0.36, bot: -0.32, vee: 0.7 }, { z: 0.35, hw: 0.26, top: 0.32, bot: -0.3, vee: 0.7 }, { z: 0.75, hw: 0.08, top: 0.1, bot: -0.1 }],
      });
      k.pane([s * 0.75, 0.36, 1.45], [-s, 0.55, -0.25], 0.2, 0.13, 0xffa53a, brass, { mullions: false });
      k.tube([k.onSurface([s * 0.55, 0.28, 1.45], [s, 0, 0], 0.7).toArray(), [s * 1.0, 0.28, 1.45]], 0.06, iron, { segs: 10 });
      k.strakeOn(pod, s > 0 ? 0.25 : 0.75, 0.06, red, { t0: 0.15, t1: 0.85, lift: 0.4 });
      k.rivetsOn(pod, s > 0 ? 0.1 : 0.9, 0.3, 0.025, brass);
    });

    // crown of spiked bat fins raking up and aft over the spine, plus stern spikes
    k.lathe([[0, 0], [0.3, 0], [0.34, 0.4], [0.2, 0.9], [0, 1.0]], [0, 1.28, -0.75], [0, 1.45, -0.85], brass, 14);
    k.both((s) => {
      const crown = [[0.5, 0.55, 5.6, 9], [0.15, 0.2, 6.4, 11], [-0.3, -0.15, 5.0, 9]];
      for (const [up, fwd, r] of crown) {
        fanFin(k, {
          name: 'crown fin', pivot: [s * 0.18, 1.55, -0.8], lead: [s * 0.85, up, fwd], trail: [s * 0.3, 0.12, -1],
          radius: () => r, battens: 4, nv: 8, nu: 7, pins: { luff: 1 },
          mask: tatter({ scallop: 0.1, battens: 4, leech: 0.02, seed: 13 }), cloth: cloth(21),
          sparMat: iron, sparR: 0.05, slack: 1.015,
        });
      }
      k.spar([s * 0.25, 0.35, -6.9], [s * 1.5, 1.15, -10.6], 0.05, 0.01, iron);
    });
    k.spar([0, 0.9, -7.1], [0, 1.5, -11.2], 0.06, 0.01, iron);

    // pennants at the wing tips and a red band on the fin
    // long needle spikes off each wing tip, as in the plate
    k.both((s) => {
      k.spar([s * 9.0, 3.05, -3.4], [s * 13.2, 4.1, -7.4], 0.06, 0.008, iron);
      k.spar([s * 7.5, -8.5, 0.9], [s * 10.8, -12.2, -0.6], 0.05, 0.008, iron);
    });

    // rigging: wing tips to the nose and the tail, lower wings to the keel
    k.rope([9.2, 3.1, -3.2], [0, 0.65, 9.2], { color: 0x3a2a20, radius: 0.025, block: false, slack: 1.002 });
    k.rope([-9.2, 3.1, -3.2], [0, 0.65, 9.2], { color: 0x3a2a20, radius: 0.025, block: false, slack: 1.002 });
    k.rope([9.2, 3.1, -3.2], [0.3, 0.4, -6.8], { color: 0x3a2a20, radius: 0.025, block: false, slack: 1.002 });
    k.rope([-9.2, 3.1, -3.2], [-0.3, 0.4, -6.8], { color: 0x3a2a20, radius: 0.025, block: false, slack: 1.002 });
    k.rope([7.6, -8.6, 1.0], [0.5, -0.6, 3.4], { color: 0x3a2a20, radius: 0.022, block: false, slack: 1.002 });
    k.rope([-7.6, -8.6, 1.0], [-0.5, -0.6, 3.4], { color: 0x3a2a20, radius: 0.022, block: false, slack: 1.002 });
  },
};

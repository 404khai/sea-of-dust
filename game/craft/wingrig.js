import { weather } from '../../airships/engine/kit.js';

// WingRig: an articulated, deployable wing kit for any airship, plus sail furling.
// Each wing is a bone chain on its leading edge (shoulder -> elbow -> wrist -> tip) with finger ribs
// hinged along the hand. Joint angles are DELTAS from the deployed pose (all zero = the membrane's
// built rest shape), so forward kinematics rigidly carries the leading edge and the finger rows, while
// panels between key rows are ruled between neighbouring ribs (a bat's membrane between its fingers).
// Every frame the posed shape is written into membrane.rest; pinned particles follow, cloth does the rest.

const D2R = Math.PI / 180;
// per ship: shoulder [y, z] on the hull flank, semi-span and root chord as fractions of hull length,
// canvas from that ship's sail cloth; `drive` re-uses the ship's own wing membranes on the same joints
const CFG = {
  dauntless: { drive: ['starboard wing', 'port wing'], wood: 0x4a2e1c, brass: 0xb98c4c, r: 0.2 },
  manta: { drive: ['port wing', 'starboard wing'], wood: 0x3a2a20, brass: 0xc8b48a, r: 0.24 },
  trident: { at: [0.9, 1.5], span: 0.58, chord: 0.3, wood: 0x2e2a26, brass: 0xa88a50, cloth: { color: 0xd6ccb8, seams: 7, seamAxis: 'u', stains: 0.4, edge: 0x6a5c48, translucency: 0.28, stripes: [{ v0: 0.0, v1: 0.04, color: 0xb3261c }] } },
  ashdhow: { at: [0.6, 3], span: 0.46, chord: 0.24, wood: 0x4a4642, brass: 0x8a8070, cloth: { color: 0x3b3b3d, seams: 5, seamAxis: 'u', stains: 0.15, edge: 0x141414 } },
  dragon: { at: [0.9, 1], span: 0.5, chord: 0.28, wood: 0x2a2620, brass: 0x9a7a44, cloth: { color: 0x2b2e28, seams: 8, seamAxis: 'u', stains: 0.3, edge: 0x20241f, mottle: 0.28, streaks: 1.3, wear: 5, fade: 0.04, hem: 0.024, translucency: 0.1 } },
  shark: { at: [0.9, 0.5], span: 0.52, chord: 0.3, wood: 0x3a2a20, brass: 0xb08a4a, cloth: { color: 0xd0473b, seams: 3, seamAxis: 'u', stains: 0.35, edge: 0x7a2018, stripes: [{ v0: 0.12, v1: 0.2, color: 0xf2ece2 }] } },
  glider: { drive: ['starboard wing', 'port wing'], wood: 0x3c3934, brass: 0xb28a46, r: 0.12 },
  esterlla: { at: [1.2, -2], span: 0.46, chord: 0.24, wood: 0x5e452c, brass: 0xb08a4a, cloth: { color: 0x8a1a12, seams: 7, seamAxis: 'u', stains: 0.4, mottle: 0.16, streaks: 0.6, wear: 2, fade: 0, translucency: 0.1, edge: 0x2a0805 } },
  raider: { at: [-0.2, -6], span: 0.45, chord: 0.24, wood: 0x2a1c14, brass: 0xc49a50, iron: 0x3a3430, cloth: { color: 0x741a14, seams: 7, seamAxis: 'u', stains: 0.85, mottle: 0.3, streaks: 1.2, wear: 4, fade: 0.06, translucency: 0.16, edge: 0x3a0e0a, patches: [{ u: 0.3, v: 0.5, w: 0.12, h: 0.1, color: 0xa88a3c, blend: 0.35 }] } },
};
const AUTO = { at: [0.5, 0], span: 0.5, chord: 0.28, cloth: { color: 0xe0d2b4, seams: 5, seamAxis: 'u', stains: 0.3, edge: 0x5a4030 } };
// folded pose: in-plane bone headings (deg, 0 = outboard, 90 = aft), wing-plane tilt when folded, and when lifted
const FOLD = { hum: 60, fore: -82, hand: 86, tilt: 52, lift: 38 };
// deploy sequencing windows [start, length] over deploy 0..1: shoulder swing, elbow, wrist+fingers, lower, sails
const PH = [[0, 0.34], [0.2, 0.34], [0.4, 0.34], [0.62, 0.38], [0.55, 0.45]];
const NAMES = ['shoulder', 'elbow', 'wrist', 'lower'];
const SURF_SET = 0.5, BEAT = 1.3, FLAP_DEG = 18;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
// each stroke ends with a small locking overshoot
const lock = (x) => { x = clamp01(x); const e = ease(x); return x >= 1 ? 1 : e + 0.07 * Math.sin(Math.PI * e) * e * e; };

// constraint rest lengths: t = 1 keeps the built lengths, t = 0 matches the current rest shape exactly
function easeLengths(m, cl0, t) {
  const { ca, cb, cl, rest: R, slack } = m;
  if (t >= 1) { cl.set(cl0); return; }
  for (let c = 0; c < cl.length; c++) {
    const pa = ca[c] * 3, pb = cb[c] * 3;
    const d = Math.sqrt((R[pa] - R[pb]) ** 2 + (R[pa + 1] - R[pb + 1]) ** 2 + (R[pa + 2] - R[pb + 2]) ** 2) * slack;
    cl[c] = d + (cl0[c] - d) * t;
  }
}

export class WingRig {
  constructor(ship, THREE) {
    this.ship = ship; this.T = THREE; this.kit = ship.kit;
    this.cfg = CFG[ship.def.id] || AUTO;
    this.deploy = 0; this.target = 0; this.onEvent = null;
    this.ctl = { roll: 0, pitch: 0, flap: 0 }; this._c = { roll: 0, pitch: 0, flap: 0 };
    this.phase = 0; this.strokeVel = 0; this.wingArea = 0; this.joints = [];
    this._ph = PH.map(() => 0); this.added = []; this._geos = [];
    const k = this.kit, cfg = this.cfg;
    this.mats = { wood: k.wood(cfg.wood ?? 0x3a2a1c, { seed: 77 }), brass: k.brass(cfg.brass ?? 0xb58a4a), iron: k.metal(cfg.iron ?? 0x34302c, { roughness: 0.5, metalness: 0.75 }) };
    this.wings = cfg.drive ? cfg.drive.map((n) => k.membranes.find((m) => m.name === n)).filter(Boolean).map((m) => this._driven(m)) : [1, -1].map((s) => this._newWing(s));
    this.wingMembranes = this.wings.map((w) => w.m);
    this.fullArea = this.wingMembranes.reduce((a, m) => a + m.area, 0);
    this.sails = k.membranes.filter((m) => m.kind !== 'pennant' && !this.wingMembranes.includes(m)).map((m) => this._sail(m));
    this.sailArea = this.sails.reduce((a, s) => a + s.m.area, 0);
    // pennants flown from a wing or fin tip ride the nearest particle of that canvas
    this.riders = [];
    for (const p of k.membranes) if (p.kind === 'pennant') {
      let best = null, bd = 2.5;
      for (const w of [...this.wings, ...this.sails]) for (let n = 0; n < w.m.N; n++) {
        const d = Math.hypot(w.orig[n * 3] - p.rest[0], w.orig[n * 3 + 1] - p.rest[1], w.orig[n * 3 + 2] - p.rest[2]);
        if (d < bd) { bd = d; best = { p, w, n, orig: Float32Array.from(p.rest) }; }
      }
      if (best) this.riders.push(best);
    }
    this._buildVisuals();
    this._ph = PH.map(() => 0);
    this._pose(); this._posed = 0;
    for (const m of k.membranes) m.reset();
  }

  setControl({ roll = 0, pitch = 0, flap = 0 } = {}) { const c = this.ctl; c.roll = Math.max(-1, Math.min(1, roll)); c.pitch = Math.max(-1, Math.min(1, pitch)); c.flap = clamp01(flap); }

  update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const d0 = this.deploy, st = dt / 1.6;
    this.deploy = this.target > d0 ? Math.min(this.target, d0 + st) : Math.max(this.target, d0 - st);
    const c = this._c, a = 1 - Math.exp(-dt * 6);
    c.roll += (this.ctl.roll - c.roll) * a; c.pitch += (this.ctl.pitch - c.pitch) * a;
    c.flap += (this.ctl.flap * this._ph[3] - c.flap) * (1 - Math.exp(-dt * 3));
    const w = 2 * Math.PI * BEAT * (0.6 + 0.4 * this.ctl.flap);
    if (c.flap > 0.004) {
      const cyc = Math.floor((this.phase - Math.PI / 2) / (2 * Math.PI));
      this.phase += dt * w;
      // downstroke starts at the top of the beat (raise peaks at phase pi/2)
      if (Math.floor((this.phase - Math.PI / 2) / (2 * Math.PI)) > cyc && c.flap > 0.15) this._emit('flap', { strength: c.flap });
    }
    this._flapRate = c.flap * FLAP_DEG * D2R * Math.cos(this.phase) * w;
    // deploy written from outside (a snap, not a stroke): re-seat the cloth on the new pose instead of
    // letting it whip across tens of metres in one step
    const snap = Math.abs(d0 - this._posed) > 0.08;
    this._pose();
    if (snap) for (const m of this.kit.membranes) m.reset();
    this._posed = this.deploy;
  }

  _phases() {
    const d = this.deploy, ph = PH.map(([s, l], i) => (i === 4 ? ease((d - s) / l) : lock((d - s) / l)));
    for (let i = 0; i < 4; i++) {
      const p = this._ph[i], n = ph[i];
      if ((p < 1 && n >= 1) || (p > 0 && n <= 0)) this._emit('joint', { i, name: NAMES[i], open: n >= 1 });
    }
    if (this._ph[4] < 0.97 && ph[4] >= 0.97) this._emit('sail', { strength: Math.min(1, 0.5 + this.sailArea / 800) });
    return (this._ph = ph);
  }

  _pose() {
    const T = this.T, [pS, pE, pW, pL, pSail] = this._phases(), c = this._c;
    const fl = c.flap * Math.sin(this.phase), lag1 = c.flap * Math.sin(this.phase - 0.7), lag2 = c.flap * Math.sin(this.phase - 1.3);
    const open = pE * 0.5 + pW * 0.5;
    let area = 0, sv = 0;
    this.joints.length = 0;
    for (const w of this.wings) {
      const s = w.s, F = w.fold;
      // roll: differential dihedral + opposed tip warp; pitch: sweep + common tip warp
      const raise = lerp(lerp(F.raise, F.lift, pS), 0, pL) + fl * FLAP_DEG * D2R - s * c.roll * 7 * D2R;
      const sweep = lerp(F.sweep, 0, pS) - c.pitch * 7 * D2R;
      const elbow = lerp(F.elbow, 0, pE) + lag1 * 5 * D2R;
      const wrist = lerp(F.wrist, 0, pW) - lag1 * 4 * D2R;
      const flex = -lag2 * 14 * D2R * s, twist = (s * c.roll * 11 - c.pitch * 6 + lag2 * 5) * D2R;
      const q = w._q;
      w.q0.setFromAxisAngle(w.raiseAxis, s * raise).multiply(q.setFromAxisAngle(w.nA, sweep));
      w.q1.copy(w.q0).multiply(q.setFromAxisAngle(w.nA, elbow));
      w.q2.copy(w.q1).multiply(q.setFromAxisAngle(w.nA, wrist)).multiply(q.setFromAxisAngle(w.aftA, flex)).multiply(q.setFromAxisAngle(w.handA, twist));
      const J = w.J, J0 = w.J0;
      J[1].copy(J0[1]).sub(J0[0]).applyQuaternion(w.q0).add(J[0]);
      J[2].copy(J0[2]).sub(J0[1]).applyQuaternion(w.q1).add(J[1]);
      J[3].copy(J0[3]).sub(J0[2]).applyQuaternion(w.q2).add(J[2]);
      w.fingers.forEach((f, i) => w.fq[i].copy(w.q2).multiply(q.setFromAxisAngle(w.nA, lerp(f.fold, 0, pW) - lag2 * 3 * D2R * i)));
      this._write(w, open);
      area += w.m._area();
      sv -= this._flapRate * Math.abs(J[3].x - J[0].x);
      const ax = (qq) => w.nA.clone().applyQuaternion(qq);
      this.joints.push({ name: 'shoulder', side: w.side, pos: J[0].clone(), axis: w.raiseAxis.clone().multiplyScalar(s), angle: raise },
        { name: 'elbow', side: w.side, pos: J[1].clone(), axis: ax(w.q0), angle: elbow },
        { name: 'wrist', side: w.side, pos: J[2].clone(), axis: ax(w.q1), angle: wrist },
        ...w.fingers.map((f, i) => ({ name: f.j === w.tipRow ? 'tip' : `finger${i + 1}`, side: w.side, pos: w.lePt(f.j, new T.Vector3()), axis: ax(w.q2), angle: lerp(f.fold, 0, pW) })));
    }
    this.wingArea = area;
    this.strokeVel = this.wings.length ? sv / this.wings.length : 0;
    const set = lerp(SURF_SET, 1, pSail);
    for (const sl of this.sails) this._furl(sl, set);
    for (const { p, w, n, orig } of this.riders) {
      const R = w.m.rest, dx = R[n * 3] - w.orig[n * 3], dy = R[n * 3 + 1] - w.orig[n * 3 + 1], dz = R[n * 3 + 2] - w.orig[n * 3 + 2];
      for (let q = 0; q < p.N; q++) { p.rest[q * 3] = orig[q * 3] + dx; p.rest[q * 3 + 1] = orig[q * 3 + 1] + dy; p.rest[q * 3 + 2] = orig[q * 3 + 2] + dz; }
    }
    this._updateVisuals();
  }

  // posed rest for one wing: the LE rides its bones, key rows (root, fingers, tip) are rigid ribs, rows
  // between key rows are ruled between neighbouring ribs, plus the residual of the built shape (camber, curves)
  _write(w, open) {
    const { m, P, nu, nv } = w, R = m.rest, tmp = w._v, t2 = w._v2, n1 = nu + 1;
    for (const j of w.keys) {
      if (j === 0) { P.set(w.orig.subarray(0, n1 * 3), 0); continue; }
      w.lePt(j, tmp);
      const q = w.fq[w.fingerOf[j]];
      for (let i = 0; i <= nu; i++) {
        const o = (j * n1 + i) * 3;
        t2.set(w.orig[o] - w.le0[j * 3], w.orig[o + 1] - w.le0[j * 3 + 1], w.orig[o + 2] - w.le0[j * 3 + 2]).applyQuaternion(q).add(tmp);
        P[o] = t2.x; P[o + 1] = t2.y; P[o + 2] = t2.z;
      }
    }
    const rs = 0.3 + 0.7 * open;
    for (let j = 1; j < nv; j++) {
      const a = w.keyA[j], b = w.keyB[j];
      if (a === b) continue;
      const t = (j - a) / (b - a), oa = a * n1 * 3, ob = b * n1 * 3, oj = j * n1 * 3;
      w.lePt(j, tmp);
      const dx = tmp.x - lerp(P[oa], P[ob], t), dy = tmp.y - lerp(P[oa + 1], P[ob + 1], t), dz = tmp.z - lerp(P[oa + 2], P[ob + 2], t);
      const q = w.boneQ(j);
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, fu = (1 - u) * (1 - u), o = i * 3;
        t2.fromArray(w.res, oj + o).applyQuaternion(q);
        P[oj + o] = lerp(P[oa + o], P[ob + o], t) + dx * fu + t2.x * rs;
        P[oj + o + 1] = lerp(P[oa + o + 1], P[ob + o + 1], t) + dy * fu + t2.y * rs;
        P[oj + o + 2] = lerp(P[oa + o + 2], P[ob + o + 2], t) + dz * fu + t2.z * rs;
      }
    }
    R.set(P);
    // folded canvas is gathered, not crumpled: constraint lengths ease toward the posed shape and free
    // panels are held to it, then hand back to the built lengths as the wing opens
    if (open < 0.999 || !w.clDone) {
      easeLengths(m, w.cl0, open);
      const kk = 0.6 * (1 - open);
      for (let n = 0; n < m.N; n++) m.k[n] = w.k0[n] >= 1 ? w.k0[n] : Math.max(w.k0[n], kk);
      w.clDone = open >= 0.999;
    }
  }

  // ---------------------------------------------------------------- sail furling
  _sail(m) {
    const T = this.T, r = m.rest, nu = m.nu, nv = m.nv, at = (i, j) => new T.Vector3().fromArray(r, m.idx(i, j) * 3);
    const fan = at(0, 0).distanceTo(at(0, nv)) < 0.12 * at(0, 0).distanceTo(at(nu, 0));
    const n = at(nu, nv >> 1).sub(at(0, nv >> 1)).cross(at(nu >> 1, nv).sub(at(nu >> 1, 0))).normalize();
    let cy = 0; for (let q = 0; q < m.N; q++) cy += r[q * 3 + 1];
    // canvas hanging below the keel furls tighter for sand-surfing
    const sl = { m, orig: Float32Array.from(r), k0: Float32Array.from(m.k), cl0: Float32Array.from(m.cl), fan, n, set: -1, surf: cy / m.N < -1 ? 0.2 : SURF_SET };
    if (fan) {
      // fan fins close like a folding fan onto whichever edge batten points furthest aft
      const piv = at(0, 0), d0 = at(nu, 0).sub(piv).normalize(), d1 = at(nu, nv).sub(piv).normalize();
      sl.toward = -d0.z - 0.5 * Math.abs(d0.y) > -d1.z - 0.5 * Math.abs(d1.y) ? 0 : nv;
      sl.piv = piv;
    }
    return sl;
  }

  // brail toward the luff (fans: close toward the aft batten) in zig-zag pleats whose depth keeps every
  // cloth link at its built length, so the gathered canvas is at rest and stays stable at any speed
  _furl(sl, set) {
    const f = lerp(sl.surf, 1, (set - SURF_SET) / (1 - SURF_SET));
    if (Math.abs(f - sl.set) < 1e-5) return;
    sl.set = f;
    const { m, orig: O, n } = sl, R = m.rest, nu = m.nu, nv = m.nv, pleat = 0.4 * Math.sqrt(Math.max(0, 1 - f * f));
    if (!sl.fan) {
      for (let j = 0; j <= nv; j++) {
        const l = m.idx(0, j) * 3;
        for (let i = 0; i <= nu; i++) {
          const o = m.idx(i, j) * 3, a = o - 3;
          const z = i & 1 ? Math.hypot(O[o] - O[a], O[o + 1] - O[a + 1], O[o + 2] - O[a + 2]) * pleat : 0;
          R[o] = O[l] + (O[o] - O[l]) * f + n.x * z; R[o + 1] = O[l + 1] + (O[o + 1] - O[l + 1]) * f + n.y * z; R[o + 2] = O[l + 2] + (O[o + 2] - O[l + 2]) * f + n.z * z;
        }
      }
    } else {
      const p = sl.piv, e = sl.toward, a = this._fa ??= new this.T.Vector3(), b = this._fb ??= new this.T.Vector3(), t = 1 - f;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const o = m.idx(i, j) * 3, oe = m.idx(i, e) * 3;
        a.set(O[o] - p.x, O[o + 1] - p.y, O[o + 2] - p.z); const r = a.length() || 1e-6;
        b.set(O[oe] - p.x, O[oe + 1] - p.y, O[oe + 2] - p.z).normalize();
        a.divideScalar(r).lerp(b, t).normalize().multiplyScalar(r);
        const z = j & 1 ? r * (Math.PI / nv) * 0.5 * pleat : 0;
        R[o] = p.x + a.x + n.x * z; R[o + 1] = p.y + a.y + n.y * z; R[o + 2] = p.z + a.z + n.z * z;
      }
    }
    const kk = 0.3 * (1 - f) / (1 - sl.surf + 1e-6);
    for (let q = 0; q < m.N; q++) m.k[q] = m.invW[q] === 0 ? sl.k0[q] : Math.min(0.95, Math.max(sl.k0[q], kk));
    easeLengths(m, sl.cl0, f >= 0.999 ? 1 : 0.35 + 0.65 * f);
  }

  // ---------------------------------------------------------------- wing construction
  _flank(y, z, s) {
    const L = this.ship.def.length ?? 30, h = this.kit.surfaceHit([s * L, y, z], [-s, 0, 0], { max: L, back: 0 });
    return h ? h.point : new this.T.Vector3(s * 2.5, y, z);
  }

  _newWing(s) {
    const T = this.T, V = T.Vector3, cfg = this.cfg, L = this.ship.def.length ?? 30;
    const b = cfg.span * L, c = cfg.chord * L, [y, z] = cfg.at, r = Math.max(0.14, 0.016 * b);
    const S = this._flank(y, z, s).add(new V(s * r * 2.2, 0, 0));
    const Hp = this._flank(y - 0.1 * c, z - c * 0.92, s).add(new V(s * 0.1, 0, 0));
    const dih = 6 * D2R, ex = new V(s * Math.cos(dih), Math.sin(dih), 0), ez = new V(0, 0, 1), n0 = new V().crossVectors(ez, ex).normalize();
    const P = (a, cc) => S.clone().addScaledVector(ex, a * b).addScaledVector(ez, cc);
    const E = P(0.28, 0.03 * b), W = P(0.58, 0.05 * b), Tp = P(1.0, -0.3 * b), hand = Tp.clone().sub(W);
    const root = (f) => W.clone().addScaledVector(hand, f);
    const rib = (f, sp, ch) => root(f).addScaledVector(ex, sp * b).addScaledVector(ez, -ch * c);
    const nu = 10, nv = 12;
    // LE rows: 0..3 humerus, 3..6 forearm, 6..12 hand; fingers at rows 6 (wrist), 8, 10, and the tip row 12
    const leKey = [[0, S], [3, E], [6, W], [8, root(0.1)], [10, root(0.28)], [12, Tp]];
    const teKey = [[0, Hp], [6, rib(0, 0.04, 1.0)], [8, rib(0.1, 0.2, 0.8)], [10, rib(0.26, 0.28, 0.46)], [12, Tp.clone().addScaledVector(ex, 0.03 * b).addScaledVector(ez, -0.1 * c)]];
    const interp = (keys, j) => { for (let q = 0; q < keys.length - 1; q++) { const [ja, A] = keys[q], [jb, B] = keys[q + 1]; if (j <= jb) { const t = (j - ja) / (jb - ja); return { p: A.clone().lerp(B, t), t, g: jb - ja }; } } };
    const shape = (u, v) => {
      const j = Math.round(v * nv), le = interp(leKey, j).p, te = interp(teKey, j);
      // scalloped trailing edge between ribs, light camber in the free panels
      const sc = Math.sin(Math.PI * te.t) * 0.06 * te.g * c / 2;
      return le.lerp(te.p.addScaledVector(ez, sc), u).addScaledVector(n0, 0.05 * c * 4 * u * (1 - u) * Math.sin(Math.PI * te.t)).toArray();
    };
    const keyRows = new Set([0, 6, 8, 10, 12]);
    const anchor = (u, v, i, j) => (i === 0 || j === 0 ? 1 : keyRows.has(j) ? (u < 0.85 ? 1 : 0.6) : 0.012 + 0.04 * (1 - u));
    const m = this.kit.membrane({ name: s > 0 ? 'starboard wing' : 'port wing', kind: 'wing', nu, nv, shape, anchor, density: 0.6, slack: 1.03, stiffness: 0.92, bend: 0.1, flutter: 0.3,
      cloth: { ...cfg.cloth, seed: 200 + (s > 0 ? 1 : 2), w: 256, h: 256 } });
    return Object.assign(this._rigWing(m, s, { jE: 3, jW: 6, fingers: [6, 8, 10], tipRow: 12 }), { own: true, boneR: r });
  }

  _driven(m) {
    let sx = 0; for (let n = 0; n < m.N; n++) sx += m.rest[n * 3];
    const s = sx >= 0 ? 1 : -1, nv = m.nv, nu = m.nu, stride = Math.max(1, Math.round(nv / 5));
    const jE = Math.round(nv * 0.3), jW = Math.round(nv * 0.58);
    const fingers = [jW]; for (let j = jW + 1; j < nv - 1; j++) if (j % stride === 0 && j - fingers[fingers.length - 1] >= 2) fingers.push(j);
    const kOrig = Float32Array.from(m.k), wOrig = Float32Array.from(m.invW);
    // the leading edge and finger rows are rigid bones now: pin them
    const pin = (i, j) => { const id = m.idx(i, j); m.k[id] = 1; m.invW[id] = 0; };
    for (let j = 0; j <= nv; j++) pin(0, j);
    for (const j of [...fingers, nv]) for (let i = 0; i <= Math.floor(nu * 0.8); i++) pin(i, j);
    const sc = Math.sqrt(m.area / 160);
    return Object.assign(this._rigWing(m, s, { jE, jW, fingers, tipRow: nv }), { own: false, boneR: (this.cfg.r ?? 0.2) * Math.max(0.75, Math.min(1.2, sc)), kOrig, wOrig });
  }

  // shared FK setup for a wing membrane built in its deployed pose
  _rigWing(m, s, { jE, jW, fingers, tipRow }) {
    const T = this.T, V = T.Vector3, nu = m.nu, nv = m.nv;
    const orig = Float32Array.from(m.rest), at = (i, j) => new V().fromArray(orig, m.idx(i, j) * 3);
    const le0 = new Float32Array((nv + 1) * 3); for (let j = 0; j <= nv; j++) at(0, j).toArray(le0, j * 3);
    const J0 = [at(0, 0), at(0, jE), at(0, jW), at(0, tipRow)];
    const span = J0[3].clone().sub(J0[0]), chord = at(nu, 0).sub(J0[0]);
    const n0 = new V().crossVectors(chord, span).normalize(); if (n0.y < 0) n0.negate();
    // in-plane rotations about nA = s*n0 turn a bone from outboard toward aft on both sides
    const nA = n0.clone().multiplyScalar(s), out = span.clone().projectOnPlane(n0).normalize(), aft = new V().crossVectors(nA, out).normalize();
    const head = (d) => Math.atan2(d.dot(aft), d.dot(out));
    const hand = J0[3].clone().sub(J0[2]);
    const sweep = FOLD.hum * D2R - head(J0[1].clone().sub(J0[0]));
    const elbow = FOLD.fore * D2R - sweep - head(J0[2].clone().sub(J0[1]));
    const wrist = FOLD.hand * D2R - sweep - elbow - head(hand);
    const dihedral = Math.asin(Math.max(-1, Math.min(1, -s * n0.x)));
    const keys = [...new Set([0, ...fingers, tipRow])].sort((a, b) => a - b);
    const keyA = new Int32Array(nv + 1), keyB = new Int32Array(nv + 1), fingerOf = {};
    for (let j = 0; j <= nv; j++) { keyA[j] = Math.max(...keys.filter((q) => q <= j)); keyB[j] = Math.min(...keys.filter((q) => q >= j)); }
    // folded fingers close onto the hand bone
    const fingerList = keys.filter((j) => j > 0).map((j, f) => { fingerOf[j] = f; return { j, fold: j === tipRow ? 0 : (head(hand) - head(at(nu, j).sub(at(0, j)))) * 0.9 }; });
    const w = {
      m, s, side: s > 0 ? 'starboard' : 'port', nu, nv, orig, le0, J0, J: J0.map((p) => p.clone()), jE, jW, tipRow, keys, keyA, keyB, fingerOf, fingers: fingerList,
      fold: { sweep, elbow, wrist, raise: FOLD.tilt * D2R - dihedral, lift: FOLD.lift * D2R }, nA, raiseAxis: new V(0, 0, 1), aftA: aft, handA: hand.clone().normalize().multiplyScalar(s),
      q0: new T.Quaternion(), q1: new T.Quaternion(), q2: new T.Quaternion(), fq: fingerList.map(() => new T.Quaternion()), _q: new T.Quaternion(), _v: new V(), _v2: new V(),
      P: new Float32Array(orig.length), res: new Float32Array(orig.length), cl0: Float32Array.from(m.cl), k0: Float32Array.from(m.k),
    };
    w.bone = (j) => (j <= jE ? 0 : j <= jW ? 1 : 2);
    w.boneQ = (j) => (j <= jE ? w.q0 : j <= jW ? w.q1 : w.q2);
    w.lePt = (j, o) => { const b = w.bone(j); return o.set(le0[j * 3] - J0[b].x, le0[j * 3 + 1] - J0[b].y, le0[j * 3 + 2] - J0[b].z).applyQuaternion(w.boneQ(j)).add(w.J[b]); };
    // residual = built shape minus the ruled shape at full deploy (all joint deltas zero)
    for (let j = 0; j <= nv; j++) {
      const a = keyA[j], b = keyB[j]; if (a === b) continue;
      const t = (j - a) / (b - a);
      for (let i = 0; i <= nu; i++) {
        const fu = (1 - i / nu) ** 2, o = m.idx(i, j) * 3, oa = m.idx(i, a) * 3, ob = m.idx(i, b) * 3;
        for (let c = 0; c < 3; c++) w.res[o + c] = orig[o + c] - (lerp(orig[oa + c], orig[ob + c], t) + (le0[j * 3 + c] - lerp(le0[a * 3 + c], le0[b * 3 + c], t)) * fu);
      }
    }
    return w;
  }

  // ---------------------------------------------------------------- visuals: bones, hinge knuckles, rams
  _buildVisuals() {
    const T = this.T, V = T.Vector3, k = this.kit, up = new V(0, 1, 0);
    const cyl = (rt, rb, seg) => { const g = new T.CylinderGeometry(rt, rb, 1, seg, 1, false); g.translate(0, 0.5, 0); return weather(g, { dust: 0.25, grime: 0.2, keelY: 0, topY: 1 }); };
    const ctr = (seg) => weather(new T.CylinderGeometry(1, 1, 1, seg, 1, false), { dust: 0.15, grime: 0.2 });
    let nb = 0, nk = 0;
    for (const w of this.wings) { nb += (w.own ? 2 + w.fingers.length : 0) + 1; nk += 3 + w.fingers.length + 2; }
    const inst = (g, mat, n) => { const im = new T.InstancedMesh(g, mat, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; k.root.add(im); this.added.push(im); this._geos.push(g); return im; };
    this.vBone = inst(cyl(0.72, 1, 10), this.mats.wood, nb);
    this.vRod = inst(cyl(1, 1, 8), this.mats.brass, this.wings.length);
    this.vBarrel = inst(cyl(1, 1, 12), this.mats.iron, this.wings.length);
    this.vKnuck = inst(ctr(16), this.mats.brass, nk);
    this.vPin = inst(ctr(8), this.mats.iron, nk);
    const fixed = (g, mat, p, dir) => { const o = new T.Mesh(weather(g, { dust: 0.2, grime: 0.3 }), mat); o.position.copy(p); o.quaternion.setFromUnitVectors(up, dir); o.castShadow = o.receiveShadow = true; k.root.add(o); this.added.push(o); this._geos.push(g); };
    for (const w of this.wings) {
      const r = w.boneR, S = w.J0[0], out = new V(w.s, 0, 0);
      // shoulder housing on the flank and the ram's foot below and aft of it
      fixed(new T.CylinderGeometry(r * 2.2, r * 2.9, r * 2.6, 18), this.mats.iron, S.clone().addScaledVector(out, -r * 1.4), out);
      const foot = this._flank(S.y - Math.max(1.0, r * 8), S.z - Math.max(1.4, r * 9), w.s);
      w.braceFoot = foot.addScaledVector(out, r * 0.9);
      fixed(new T.CylinderGeometry(r * 1.2, r * 1.6, r * 1.8, 14), this.mats.brass, w.braceFoot.clone().addScaledVector(out, -r * 0.6), out);
    }
    // barrel shorter than the closest approach of the ram ends over the whole stroke
    const e = new V(), dmin = this.wings.map(() => Infinity);
    this._noVis = true;
    for (let d = 0; d <= 1.0001; d += 0.05) { this.deploy = d; this._pose(); this.wings.forEach((w, i) => (dmin[i] = Math.min(dmin[i], this._braceEnd(w, e).distanceTo(w.braceFoot)))); }
    this._noVis = false; this.deploy = 0;
    this.wings.forEach((w, i) => (w.barrel = dmin[i] * 0.8));
  }

  _braceEnd(w, o) { return o.copy(w.J[0]).lerp(w.J[1], 0.7); }

  _updateVisuals() {
    if (this._noVis || !this.vBone) return;
    const T = this.T, V = T.Vector3, v = (this._vv ??= { m4: new T.Matrix4(), q: new T.Quaternion(), sc: new V(), a: new V(), b: new V(), d: new V(), e: new V(), up: new V(0, 1, 0) });
    const { m4, q, sc, a, b, d, e, up } = v;
    let ib = 0, ik = 0;
    const seg = (im, i, p0, p1, r) => { d.subVectors(p1, p0); const l = d.length() || 1e-4; q.setFromUnitVectors(up, d.divideScalar(l)); m4.compose(p0, q, sc.set(r, l, r)); im.setMatrixAt(i, m4); };
    const knuck = (p, axis, r, len) => {
      q.setFromUnitVectors(up, e.copy(axis).normalize());
      m4.compose(p, q, sc.set(r * 1.5, r * len, r * 1.5)); this.vKnuck.setMatrixAt(ik, m4);
      m4.compose(p, q, sc.set(r * 0.55, r * (len + 1.2), r * 0.55)); this.vPin.setMatrixAt(ik++, m4);
    };
    this.wings.forEach((w, wi) => {
      const r = w.boneR, J = w.J, R = w.m.rest, nu = w.nu;
      const nE = w.nA.clone().applyQuaternion(w.q0), nW = w.nA.clone().applyQuaternion(w.q1), nH = w.nA.clone().applyQuaternion(w.q2);
      if (w.own) {
        seg(this.vBone, ib++, J[0], J[1], r); seg(this.vBone, ib++, J[1], J[2], r * 0.8); seg(this.vBone, ib++, J[2], J[3], r * 0.6);
        for (const f of w.fingers) if (f.j !== w.tipRow) { a.fromArray(R, f.j * (nu + 1) * 3); b.fromArray(R, (f.j * (nu + 1) + nu) * 3); seg(this.vBone, ib++, a, b, r * 0.4); }
      }
      // ram: the iron barrel pivots on its hull foot, the brass rod slides out to the humerus lug
      this._braceEnd(w, b); const L = b.distanceTo(w.braceFoot);
      a.copy(w.braceFoot).lerp(b, Math.min(0.95, w.barrel / L));
      seg(this.vBarrel, wi, w.braceFoot, a, r * 0.6);
      seg(this.vRod, wi, w.braceFoot.clone().lerp(b, 0.5 * Math.min(0.95, w.barrel / L)), b, r * 0.28);
      const lug = b.clone(); seg(this.vBone, ib++, lug.clone().addScaledVector(nE, -r * 0.2), lug.addScaledVector(nE, -r * 1.2), r * 0.45);
      knuck(J[0], w.raiseAxis, r * 1.3, 2.4);
      knuck(J[1], nE, r * 1.05, 2.6); knuck(J[2], nW, r * 0.9, 2.6);
      for (const f of w.fingers) knuck(w.lePt(f.j, a), nH, r * (f.j === w.tipRow ? 0.5 : 0.62), 2.2);
      const ra = e.subVectors(b, w.braceFoot).cross(nE).normalize().clone();
      for (const p of [w.braceFoot, b.clone().addScaledVector(nE, -r * 1.2)]) knuck(p, ra, r * 0.62, 2.0);
    });
    for (const im of [this.vBone, this.vKnuck, this.vPin, this.vRod, this.vBarrel]) im.instanceMatrix.needsUpdate = true;
    this.vBone.count = ib; this.vKnuck.count = ik; this.vPin.count = ik;
  }

  _emit(name, data) { try { this.onEvent?.(name, data); } catch (e) { console.error(e); } }

  dispose() {
    const k = this.kit;
    for (const o of this.added) o.parent?.remove(o);
    for (const g of this._geos) g.dispose();
    for (const sl of this.sails) { sl.m.rest.set(sl.orig); sl.m.k.set(sl.k0); sl.m.cl.set(sl.cl0); }
    for (const r of this.riders) r.p.rest.set(r.orig);
    for (const w of this.wings) {
      if (w.own) { k.membranes.splice(k.membranes.indexOf(w.m), 1); w.m.mesh.parent?.remove(w.m.mesh); w.m.dispose(); }
      else { w.m.rest.set(w.orig); w.m.cl.set(w.cl0); w.m.k.set(w.kOrig); w.m.invW.set(w.wOrig); }
    }
    this.wings = []; this.sails = []; this.wingMembranes = []; this.added = []; this._geos = [];
  }
}

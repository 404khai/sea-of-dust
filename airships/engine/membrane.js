import * as THREE from 'three';

// Membrane: a sub-stepped Verlet cloth grid for a sail, wing skin, fin or pennant.
// All state lives in the ship-root local frame (Y up, +Z bow, +X starboard).
// Grid index (i, j): i = 0..nu along `u`, j = 0..nv along `v`. shape(u, v) gives the rest pose.
// anchor(u, v) in [0, 1] is the per-substep pull back to rest: 1 = pinned to a spar, 0 = free canvas.
// mask(u, v) in [0, 1] is cloth presence: 0 cuts holes / ragged edges (alpha-tested and aero-free).

const RHO = 1.12; // kg/m^3, hot desert air

export const AERO = {
  cl(alpha) { return 1.25 * Math.sin(2 * alpha) * (alpha < 0.42 ? 1 : 0.75 + 0.25 * Math.cos(2 * (alpha - 0.42))); },
  cd(alpha) { return 0.05 + 1.25 * Math.sin(alpha) * Math.sin(alpha); },
  luff(alpha) { return Math.exp(-(alpha / 0.14) * (alpha / 0.14)); },
};

export class Membrane {
  constructor(opts) {
    this.name = opts.name || 'membrane';
    this.kind = opts.kind || 'sail';
    const nu = (this.nu = opts.nu ?? 12);
    const nv = (this.nv = opts.nv ?? 10);
    this.shape = opts.shape;
    this.anchorFn = opts.anchor || ((u) => (u === 0 ? 1 : 0.004));
    this.maskFn = opts.mask || (() => 1);
    this.density = opts.density ?? 0.7; // kg/m^2 of canvas (visual mass, not structural)
    this.slack = opts.slack ?? 1.025;
    this.stiffness = opts.stiffness ?? 0.9;
    this.bend = opts.bend ?? 0.12;
    this.damping = opts.damping ?? 0.985;
    this.gravity = opts.gravity ?? 3.0;
    this.aeroScale = opts.aeroScale ?? 1;
    this.flutter = opts.flutter ?? 0.35;
    const N = (this.N = (nu + 1) * (nv + 1));
    this.rest = new Float32Array(N * 3);
    this.pos = new Float32Array(N * 3);
    this.prev = new Float32Array(N * 3);
    this.force = new Float32Array(N * 3);
    this.air = new Float32Array(N * 3);
    this.k = new Float32Array(N);
    this.mass = new Float32Array(N);
    this.cellMask = new Float32Array(nu * nv);
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const id = this.idx(i, j);
        const u = i / nu, v = j / nv;
        const p = this.shape(u, v);
        this.rest.set(p, id * 3);
        this.pos.set(p, id * 3);
        this.prev.set(p, id * 3);
        this.k[id] = Math.min(1, Math.max(0, this.anchorFn(u, v, i, j)));
      }
    }
    // coverage = fraction of a 4x4 sub-sample inside the mask; aero uses coverage, geometry keeps
    // any partly covered cell and lets the alpha-tested texture cut the exact ragged outline
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      let c = 0;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) c += this.maskFn((i + (a + 0.5) / 4) / nu, (j + (b + 0.5) / 4) / nv) >= 0.5 ? 1 : 0;
      this.cellMask[j * nu + i] = c / 16;
    }
    this._buildConstraints();
    this._lumpMass();
    this.area = this._area();
    this.telemetry = { lift: 0, drag: 0, force: [0, 0, 0], torque: [0, 0, 0], billow: 0, ce: [0, 0, 0], normal: [0, 0, 1], centroid: [0, 0, 0], liftVec: [0, 0, 0], dragVec: [0, 0, 0] };
    this._buildMesh(opts.material);
  }

  idx(i, j) { return j * (this.nu + 1) + i; }

  _buildConstraints() {
    const { nu, nv } = this;
    const a = [], b = [], s = [];
    const add = (i0, j0, i1, j1, st) => {
      if (i1 > nu || j1 > nv || i1 < 0 || j1 < 0) return;
      a.push(this.idx(i0, j0)); b.push(this.idx(i1, j1)); s.push(st);
    };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      add(i, j, i + 1, j, this.stiffness);
      add(i, j, i, j + 1, this.stiffness);
      add(i, j, i + 1, j + 1, this.stiffness * 0.6);
      add(i + 1, j, i, j + 1, this.stiffness * 0.6);
      add(i, j, i + 2, j, this.bend);
      add(i, j, i, j + 2, this.bend);
    }
    this.ca = Int32Array.from(a);
    this.cb = Int32Array.from(b);
    this.cs = Float32Array.from(s);
    this.cl = new Float32Array(a.length);
    for (let c = 0; c < a.length; c++) {
      const p = a[c] * 3, q = b[c] * 3;
      const d = Math.hypot(this.rest[p] - this.rest[q], this.rest[p + 1] - this.rest[q + 1], this.rest[p + 2] - this.rest[q + 2]);
      this.cl[c] = d * this.slack;
    }
  }

  _cellArea(i, j, P) {
    const r = P || this.rest;
    const a = this.idx(i, j) * 3, b = this.idx(i + 1, j) * 3, c = this.idx(i + 1, j + 1) * 3, d = this.idx(i, j + 1) * 3;
    const e1x = r[c] - r[a], e1y = r[c + 1] - r[a + 1], e1z = r[c + 2] - r[a + 2];
    const e2x = r[d] - r[b], e2y = r[d + 1] - r[b + 1], e2z = r[d + 2] - r[b + 2];
    const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
    return 0.5 * Math.hypot(cx, cy, cz);
  }

  _area() {
    let A = 0;
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) A += this._cellArea(i, j) * this.cellMask[j * this.nu + i];
    return A;
  }

  _lumpMass() {
    this.mass.fill(0);
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const m = Math.max(0.15, this.cellMask[j * this.nu + i]) * this._cellArea(i, j) * this.density * 0.25;
      this.mass[this.idx(i, j)] += m; this.mass[this.idx(i + 1, j)] += m;
      this.mass[this.idx(i, j + 1)] += m; this.mass[this.idx(i + 1, j + 1)] += m;
    }
    for (let n = 0; n < this.N; n++) this.mass[n] = Math.max(this.mass[n], 1e-3);
  }

  _buildMesh(material) {
    const { nu, nv, N } = this;
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.posAttr.array.set(this.pos);
    const uv = new Float32Array(N * 2);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const id = this.idx(i, j); uv[id * 2] = i / nu; uv[id * 2 + 1] = j / nv; }
    const index = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (this.cellMask[j * nu + i] <= 0) continue;
      const a = this.idx(i, j), b = this.idx(i + 1, j), c = this.idx(i + 1, j + 1), d = this.idx(i, j + 1);
      index.push(a, b, c, a, c, d);
    }
    g.setAttribute('position', this.posAttr);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.name = this.name;
  }

  // Sample apparent wind once per frame. windAt(localPos, out) must return air velocity relative
  // to the hull point in the LOCAL frame (wind minus hull motion), so cloth only adds its own velocity.
  sampleAir(windAt) {
    const p = this.pos, out = [0, 0, 0], tmp = [0, 0, 0];
    for (let n = 0; n < this.N; n++) {
      tmp[0] = p[n * 3]; tmp[1] = p[n * 3 + 1]; tmp[2] = p[n * 3 + 2];
      windAt(tmp, out);
      this.air[n * 3] = out[0]; this.air[n * 3 + 1] = out[1]; this.air[n * 3 + 2] = out[2];
    }
  }

  // Per-cell lift + drag (two triangles collapsed to one quad normal). Fills this.force, returns totals
  // about `com` in the local frame.
  computeAero(dt, time, com) {
    const { nu, nv, pos: P, prev: Q, air: W, force: F } = this;
    F.fill(0);
    let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0, lift = 0, drag = 0;
    let lx = 0, ly = 0, lz = 0, dx = 0, dy = 0, dz = 0;
    let cxs = 0, cys = 0, czs = 0, wsum = 0, nxs = 0, nys = 0, nzs = 0, ctx = 0, cty = 0, ctz = 0, at = 0;
    const inv = 1 / Math.max(dt, 1e-4);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const m = this.cellMask[j * nu + i];
      if (m <= 0) continue;
      const a = this.idx(i, j) * 3, b = this.idx(i + 1, j) * 3, c = this.idx(i + 1, j + 1) * 3, d = this.idx(i, j + 1) * 3;
      const e1x = P[c] - P[a], e1y = P[c + 1] - P[a + 1], e1z = P[c + 2] - P[a + 2];
      const e2x = P[d] - P[b], e2y = P[d + 1] - P[b + 1], e2z = P[d + 2] - P[b + 2];
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const A = 0.5 * nl * m * this.aeroScale;
      nx /= nl; ny /= nl; nz /= nl;
      const px = (P[a] + P[b] + P[c] + P[d]) * 0.25, py = (P[a + 1] + P[b + 1] + P[c + 1] + P[d + 1]) * 0.25, pz = (P[a + 2] + P[b + 2] + P[c + 2] + P[d + 2]) * 0.25;
      ctx += px * A; cty += py * A; ctz += pz * A; at += A;
      // air relative to the moving cloth
      let vx = 0, vy = 0, vz = 0;
      for (const o of [a, b, c, d]) {
        vx += W[o] - (P[o] - Q[o]) * inv; vy += W[o + 1] - (P[o + 1] - Q[o + 1]) * inv; vz += W[o + 2] - (P[o + 2] - Q[o + 2]) * inv;
      }
      vx *= 0.25; vy *= 0.25; vz *= 0.25;
      const V2 = vx * vx + vy * vy + vz * vz;
      if (V2 < 1e-4) continue;
      const V = Math.sqrt(V2);
      const ux = vx / V, uy = vy / V, uz = vz / V;
      let dn = nx * ux + ny * uy + nz * uz;
      const sgn = dn >= 0 ? 1 : -1;
      const fnx = nx * sgn, fny = ny * sgn, fnz = nz * sgn; // normal on the downwind side
      dn = Math.abs(dn);
      const alpha = Math.asin(Math.min(1, dn));
      let Lx = fnx - dn * ux, Ly = fny - dn * uy, Lz = fnz - dn * uz;
      const Ll = Math.hypot(Lx, Ly, Lz);
      if (Ll > 1e-5) { Lx /= Ll; Ly /= Ll; Lz /= Ll; } else { Lx = Ly = Lz = 0; }
      const q = 0.5 * RHO * V2 * A;
      const CL = AERO.cl(alpha), CD = AERO.cd(alpha);
      const L = q * CL, D = q * CD;
      // luffing: near-zero incidence excites a travelling wave from luff (u=0) to leech (u=1)
      const fl = q * this.flutter * AERO.luff(alpha) * Math.sin(time * (6 + V * 0.9) - i * 1.3 - j * 0.4);
      const cfx = Lx * L + ux * D + nx * fl, cfy = Ly * L + uy * D + ny * fl, cfz = Lz * L + uz * D + nz * fl;
      for (const o of [a, b, c, d]) { F[o] += cfx * 0.25; F[o + 1] += cfy * 0.25; F[o + 2] += cfz * 0.25; }
      fx += cfx; fy += cfy; fz += cfz;
      lift += L; drag += D;
      lx += Lx * L; ly += Ly * L; lz += Lz * L; dx += ux * D; dy += uy * D; dz += uz * D;
      const rx = px - com[0], ry = py - com[1], rz = pz - com[2];
      tx += ry * cfz - rz * cfy; ty += rz * cfx - rx * cfz; tz += rx * cfy - ry * cfx;
      const w = Math.hypot(cfx, cfy, cfz);
      cxs += px * w; cys += py * w; czs += pz * w; wsum += w;
      nxs += nx * A; nys += ny * A; nzs += nz * A;
    }
    const T = this.telemetry;
    T.force[0] = fx; T.force[1] = fy; T.force[2] = fz;
    T.torque[0] = tx; T.torque[1] = ty; T.torque[2] = tz;
    T.lift = lift; T.drag = drag;
    T.liftVec[0] = lx; T.liftVec[1] = ly; T.liftVec[2] = lz;
    T.dragVec[0] = dx; T.dragVec[1] = dy; T.dragVec[2] = dz;
    if (wsum > 0) { T.ce[0] = cxs / wsum; T.ce[1] = cys / wsum; T.ce[2] = czs / wsum; }
    if (at > 0) { T.centroid[0] = ctx / at; T.centroid[1] = cty / at; T.centroid[2] = ctz / at; }
    const nn = Math.hypot(nxs, nys, nzs) || 1;
    T.normal[0] = nxs / nn; T.normal[1] = nys / nn; T.normal[2] = nzs / nn;
    return T;
  }

  // gravityLocal: gravity vector in the local frame (rotates with hull attitude).
  step(dt, substeps, iterations, gravityLocal) {
    const h = dt / substeps, h2 = h * h;
    const { pos: P, prev: Q, rest: R, force: F, k: K, mass: M } = this;
    const g = gravityLocal;
    const gs = this.gravity / 9.81;
    const kPer = 1 - Math.pow(1e-3, 1 / substeps); // keeps anchor feel independent of substep count
    for (let s = 0; s < substeps; s++) {
      for (let n = 0; n < this.N; n++) {
        const o = n * 3;
        if (K[n] >= 1) { Q[o] = P[o]; Q[o + 1] = P[o + 1]; Q[o + 2] = P[o + 2]; P[o] = R[o]; P[o + 1] = R[o + 1]; P[o + 2] = R[o + 2]; continue; }
        const im = 1 / M[n];
        for (let c = 0; c < 3; c++) {
          const x = P[o + c];
          const v = (x - Q[o + c]) * this.damping;
          Q[o + c] = x;
          P[o + c] = x + v + (F[o + c] * im + g[c] * gs) * h2;
        }
        const ka = K[n] * kPer;
        if (ka > 0) {
          P[o] += (R[o] - P[o]) * ka; P[o + 1] += (R[o + 1] - P[o + 1]) * ka; P[o + 2] += (R[o + 2] - P[o + 2]) * ka;
        }
      }
      const { ca, cb, cl, cs } = this;
      for (let it = 0; it < iterations; it++) {
        for (let c = 0; c < ca.length; c++) {
          const a = ca[c], b = cb[c];
          const wa = K[a] >= 1 ? 0 : 1 / M[a], wb = K[b] >= 1 ? 0 : 1 / M[b];
          const w = wa + wb;
          if (w === 0) continue;
          const pa = a * 3, pb = b * 3;
          const ex = P[pb] - P[pa], ey = P[pb + 1] - P[pa + 1], ez = P[pb + 2] - P[pa + 2];
          const d = Math.hypot(ex, ey, ez);
          if (d < 1e-6) continue;
          const diff = (d - cl[c]) / d;
          const corr = (diff * cs[c]) / w;
          P[pa] += ex * corr * wa; P[pa + 1] += ey * corr * wa; P[pa + 2] += ez * corr * wa;
          P[pb] -= ex * corr * wb; P[pb + 1] -= ey * corr * wb; P[pb + 2] -= ez * corr * wb;
        }
      }
    }
    let nan = 0, billow = 0;
    for (let n = 0; n < this.N; n++) {
      const o = n * 3;
      if (!Number.isFinite(P[o] + P[o + 1] + P[o + 2])) {
        nan++;
        P[o] = Q[o] = R[o]; P[o + 1] = Q[o + 1] = R[o + 1]; P[o + 2] = Q[o + 2] = R[o + 2];
      }
      const d = Math.hypot(P[o] - R[o], P[o + 1] - R[o + 1], P[o + 2] - R[o + 2]);
      if (d > billow) billow = d;
    }
    this.telemetry.billow = billow;
    this.telemetry.nan = nan;
    return nan;
  }

  reset() { this.pos.set(this.rest); this.prev.set(this.rest); this.force.fill(0); }

  syncMesh() {
    this.posAttr.array.set(this.pos);
    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  point(i, j, out) {
    const o = this.idx(i, j) * 3;
    out.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
    return out;
  }

  dispose() { this.geometry.dispose(); }
}

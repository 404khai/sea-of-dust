// Sculpt: signed-distance modelling meshed with surface nets. Organic and carved parts (beast heads,
// figureheads, beaks, horns, scrollwork) are built from smooth-blended primitives, displaced by
// noise, meshed on a narrow-band grid, snapped onto the true surface along the SDF gradient, and
// given gradient normals, baked cavity occlusion and per-primitive albedo. Pure maths (no three.js),
// so the same code runs in the browser and in a node bake script.
//
// A shape is a function (x, y, z) -> signed distance (negative inside). Leaves stamp an albedo into
// the module register C; blends mix it, so every vertex knows what it is made of.

export const SCULPT_VERSION = 1;
let CR = 1, CG = 1, CB = 1;
const hex = (c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => v ** 2.2);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const tag = (f, color) => {
  if (color === undefined) return f;
  const [r, g, b] = hex(color);
  return (x, y, z) => { const d = f(x, y, z); CR = r; CG = g; CB = b; return d; };
};

// ---- primitives (all distances in metres)
export const sphere = ([cx, cy, cz], r, color) => tag((x, y, z) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r, color);
export const ellipsoid = ([cx, cy, cz], [rx, ry, rz], color) => tag((x, y, z) => {
  const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz;
  const k0 = Math.sqrt(X * X + Y * Y + Z * Z), k1 = Math.sqrt((X / rx) ** 2 + (Y / ry) ** 2 + (Z / rz) ** 2);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}, color);
// round cone (capsule with different end radii) from a to b
export const cone = (a, b, ra, rb, color) => {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az;
  const l2 = bx * bx + by * by + bz * bz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  return tag((x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const yy = px * bx + py * by + pz * bz;
    const zz = yy - l2;
    const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
  }, color);
};
// rounded box with half-extents h, rotated by Euler [rx, ry, rz] (XYZ) about its centre
export const box = ([cx, cy, cz], [hx, hy, hz], r = 0, rot = [0, 0, 0], color) => {
  const m = basis(rot);
  return tag((x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const lx = Math.abs(m[0] * px + m[1] * py + m[2] * pz) - hx + r;
    const ly = Math.abs(m[3] * px + m[4] * py + m[5] * pz) - hy + r;
    const lz = Math.abs(m[6] * px + m[7] * py + m[8] * pz) - hz + r;
    const ox = Math.max(lx, 0), oy = Math.max(ly, 0), oz = Math.max(lz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(lx, ly, lz), 0) - r;
  }, color);
};
function basis([a, b, c]) {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  // rows of R^T for R = Rx(a) Ry(b) Rz(c)
  const R = [cb * cc, -cb * sc, sb, ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb, sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb];
  return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
}
// a tapering tube through points with per-point radii: horns, tusks, spines, ropes, scrolls
export const strand = (pts, radii, color, k = 0) => {
  const rs = typeof radii === 'function' ? pts.map((_, i) => radii(i / (pts.length - 1))) : radii;
  let f = null;
  for (let i = 0; i < pts.length - 1; i++) { const c = cone(pts[i], pts[i + 1], rs[i], rs[i + 1]); f = f ? union(f, c, k) : c; }
  return tag(f, color);
};
// spiral scroll (volute) in the plane spanned by axes u, v around centre c
export const volute = (c, u, v, { r0 = 1, turns = 1.6, r1 = 0.12, t0 = 0.18, t1 = 0.06, n = 28, color } = {}) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, ang = f * turns * Math.PI * 2, rad = r0 * (1 - f * (1 - r1 / r0));
    pts.push([0, 1, 2].map((a) => c[a] + Math.cos(ang) * rad * u[a] + Math.sin(ang) * rad * v[a]));
  }
  return strand(pts, (f) => t0 + (t1 - t0) * f, color);
};

// ---- operators
export function union(a, b, k = 0) {
  if (!b) return a;
  return (x, y, z) => {
    const da = a(x, y, z), ar = CR, ag = CG, ab = CB;
    const db = b(x, y, z);
    if (k <= 0) { if (da < db) { CR = ar; CG = ag; CB = ab; return da; } return db; }
    const h = clamp(0.5 + (0.5 * (db - da)) / k, 0, 1);
    CR += (ar - CR) * h; CG += (ag - CG) * h; CB += (ab - CB) * h;
    return db + (da - db) * h - k * h * (1 - h);
  };
}
export const unionAll = (list, k = 0) => list.filter(Boolean).reduce((acc, f) => (acc ? union(acc, f, k) : f), null);
// carve b out of a; the cut faces take b's colour (a dark cutter makes a shadowed cavity)
export function subtract(a, b, k = 0) {
  return (x, y, z) => {
    const db = b(x, y, z), br = CR, bg = CG, bb = CB;
    const da = a(x, y, z);
    if (k <= 0) { if (-db > da) { CR = br; CG = bg; CB = bb; return -db; } return da; }
    const h = clamp(0.5 - (0.5 * (da + db)) / k, 0, 1);
    CR += (br - CR) * h; CG += (bg - CG) * h; CB += (bb - CB) * h;
    return da + (-db - da) * h + k * h * (1 - h);
  };
}
export const intersect = (a, b, k = 0) => (x, y, z) => { const da = a(x, y, z), ar = CR, ag = CG, ab = CB, db = b(x, y, z); if (k <= 0) { if (da > db) { CR = ar; CG = ag; CB = ab; return da; } return db; } const h = clamp(0.5 - (0.5 * (db - da)) / k, 0, 1); return db + (da - db) * h + k * h * (1 - h); };
export const mirrorX = (f, x0 = 0) => (x, y, z) => f(x0 + Math.abs(x - x0), y, z);
export const displace = (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z);
export const shell = (f, t) => (x, y, z) => Math.abs(f(x, y, z)) - t;
export const recolor = (f, color) => tag(f, color);
// paint a region (where mask(x,y,z) > 0) without changing the shape
export const paint = (f, mask, color) => { const [r, g, b] = hex(color); return (x, y, z) => { const d = f(x, y, z); const m = clamp(mask(x, y, z), 0, 1); CR += (r - CR) * m; CG += (g - CG) * m; CB += (b - CB) * m; return d; }; };

// ---- noise for hammered metal, scales, bark and bone pitting
function h3(i, j, k, s) { let n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function noise3(x, y, z, seed = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const fx = x - i, fy = y - j, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(i, j, k, seed), h3(i + 1, j, k, seed), u), L(h3(i, j + 1, k, seed), h3(i + 1, j + 1, k, seed), u), v),
    L(L(h3(i, j, k + 1, seed), h3(i + 1, j, k + 1, seed), u), L(h3(i, j + 1, k + 1, seed), h3(i + 1, j + 1, k + 1, seed), u), v), w) * 2 - 1;
}
export const fbm = (x, y, z, oct = 3, seed = 0) => { let a = 0, s = 1, t = 0; for (let o = 0; o < oct; o++) { a += noise3(x * s, y * s, z * s, seed + o) / s; t += 1 / s; s *= 2.03; } return a / t; };
// ready-made displacements
export const hammered = (amp = 0.03, freq = 2.2, seed = 1) => (x, y, z) => amp * fbm(x * freq, y * freq, z * freq, 3, seed);
export const ridges = (amp = 0.04, freq = 3, axis = 2) => (x, y, z) => amp * Math.abs(Math.sin([x, y, z][axis] * freq * Math.PI));

// ---- mesher. bounds [[x0,y0,z0],[x1,y1,z1]], cell edge in metres.
export function mesh(f, { bounds, cell = 0.1, ao = 0.35, aoDist = 0.45, smooth = 0 } = {}) {
  const [b0, b1] = bounds;
  const nx = Math.ceil((b1[0] - b0[0]) / cell) + 1, ny = Math.ceil((b1[1] - b0[1]) / cell) + 1, nz = Math.ceil((b1[2] - b0[2]) / cell) + 1;
  const N = nx * ny * nz, val = new Float32Array(N).fill(NaN);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  const B = 4, band = B * cell * 1.9;
  const cx = Math.ceil((nx - 1) / B) + 1, cy = Math.ceil((ny - 1) / B) + 1, cz = Math.ceil((nz - 1) / B) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++)
    coarse[(k * cy + j) * cx + i] = f(b0[0] + i * B * cell, b0[1] + j * B * cell, b0[2] + k * B * cell);
  let evals = cx * cy * cz;
  for (let K = 0; K < cz - 1; K++) for (let J = 0; J < cy - 1; J++) for (let I = 0; I < cx - 1; I++) {
    let near = false;
    for (let c = 0; c < 8 && !near; c++) if (Math.abs(coarse[((K + (c >> 2)) * cy + J + ((c >> 1) & 1)) * cx + I + (c & 1)]) < band) near = true;
    if (!near) continue;
    for (let k = K * B; k <= Math.min(nz - 1, K * B + B); k++) for (let j = J * B; j <= Math.min(ny - 1, J * B + B); j++) for (let i = I * B; i <= Math.min(nx - 1, I * B + B); i++) {
      const o = id(i, j, k);
      if (val[o] === val[o]) continue;
      val[o] = f(b0[0] + i * cell, b0[1] + j * cell, b0[2] + k * cell); evals++;
    }
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = id(i, j, k);
    if (val[o] === val[o]) continue;
    const I = Math.min(Math.floor(i / B), cx - 2), J = Math.min(Math.floor(j / B), cy - 2), K = Math.min(Math.floor(k / B), cz - 2);
    const u = i / B - I, v = j / B - J, w = k / B - K, C = (a, b, c) => coarse[((K + c) * cy + J + b) * cx + I + a];
    val[o] = (1 - w) * ((1 - v) * ((1 - u) * C(0, 0, 0) + u * C(1, 0, 0)) + v * ((1 - u) * C(0, 1, 0) + u * C(1, 1, 0))) + w * ((1 - v) * ((1 - u) * C(0, 0, 1) + u * C(1, 0, 1)) + v * ((1 - u) * C(0, 1, 1) + u * C(1, 1, 1)));
  }
  // surface nets: one vertex per sign-changing cell at the mean of its edge crossings
  const cid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cellId = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i;
  const P = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) { cv[c] = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (cv[c] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t); sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += (a >> 2) + (((b >> 2) - (a >> 2)) * t); n++;
    }
    cid[cellId(i, j, k)] = P.length / 3;
    P.push(b0[0] + (i + sx / n) * cell, b0[1] + (j + sy / n) * cell, b0[2] + (k + sz / n) * cell);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = val[id(i, j, k)] < 0;
    if (v0 !== (val[id(i + 1, j, k)] < 0) && i < nx - 1) quad(cid[cellId(i, j - 1, k - 1)], cid[cellId(i, j, k - 1)], cid[cellId(i, j, k)], cid[cellId(i, j - 1, k)], !v0);
    if (v0 !== (val[id(i, j + 1, k)] < 0)) quad(cid[cellId(i - 1, j, k - 1)], cid[cellId(i - 1, j, k)], cid[cellId(i, j, k)], cid[cellId(i, j, k - 1)], !v0);
    if (v0 !== (val[id(i, j, k + 1)] < 0)) quad(cid[cellId(i - 1, j - 1, k)], cid[cellId(i, j - 1, k)], cid[cellId(i, j, k)], cid[cellId(i - 1, j, k)], !v0);
  }
  // snap onto the true surface, then gradient normals, albedo and cavity occlusion
  const nv = P.length / 3, pos = new Float32Array(P), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  const e = cell * 0.25;
  const grad = (x, y, z, out) => {
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
    out[0] = a - b - c + d; out[1] = -a - b + c + d; out[2] = -a + b - c + d; out[3] = (a + b + c + d) / 4;
    return out;
  };
  const g = [0, 0, 0, 0];
  for (let v = 0; v < nv; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    grad(x, y, z, g);
    const l0 = Math.hypot(g[0], g[1], g[2]) || 1, d0 = clamp(g[3], -cell, cell);
    x -= (g[0] / l0) * d0; y -= (g[1] / l0) * d0; z -= (g[2] / l0) * d0;
    grad(x, y, z, g);
    const l = Math.hypot(g[0], g[1], g[2]) || 1, nx_ = g[0] / l, ny_ = g[1] / l, nz_ = g[2] / l;
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = nx_; nor[v * 3 + 1] = ny_; nor[v * 3 + 2] = nz_;
    let occ = 0;
    if (ao > 0) for (let s = 1; s <= 2; s++) { const h = (aoDist * s) / 2; occ += clamp((h - f(x + nx_ * h, y + ny_ * h, z + nz_ * h)) / h, 0, 1) / s; }
    f(x, y, z);
    const shade = 1 - ao * clamp(occ / 1.5, 0, 1);
    col[v * 3] = CR * shade; col[v * 3 + 1] = CG * shade; col[v * 3 + 2] = CB * shade;
  }
  // Taubin smoothing (lambda/mu) over the welded index edges: removes the stair-stepping that
  // narrow-band meshing leaves on long thin features (a neck, a tusk) without shrinking them.
  if (smooth > 0) {
    const nb = Array.from({ length: nv }, () => []), I = idx;
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)]; nb[a].push(b); nb[b].push(a); }
    const tmp = new Float32Array(nv * 3);
    for (let it = 0; it < smooth; it++) for (const [lam, flip] of [[0.55, 0], [0.55, 1]]) {
      const k = flip ? -lam : lam;
      for (let v = 0; v < nv; v++) {
        const L = nb[v];
        if (!L.length) continue;
        let sx = 0, sy = 0, sz = 0;
        for (const w of L) { sx += pos[w * 3]; sy += pos[w * 3 + 1]; sz += pos[w * 3 + 2]; }
        sx /= L.length; sy /= L.length; sz /= L.length;
        tmp[v * 3] = pos[v * 3] + (sx - pos[v * 3]) * k;
        tmp[v * 3 + 1] = pos[v * 3 + 1] + (sy - pos[v * 3 + 1]) * k;
        tmp[v * 3 + 2] = pos[v * 3 + 2] + (sz - pos[v * 3 + 2]) * k;
      }
      pos.set(tmp);
    }
    // re-snap and rebuild normals + albedo/occlusion from the smoothed surface
    for (let v = 0; v < nv; v++) {
      let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      grad(x, y, z, g);
      const l0 = Math.hypot(g[0], g[1], g[2]) || 1, d0 = clamp(g[3], -cell, cell);
      x -= (g[0] / l0) * d0; y -= (g[1] / l0) * d0; z -= (g[2] / l0) * d0;
      grad(x, y, z, g);
      const l = Math.hypot(g[0], g[1], g[2]) || 1, nx_ = g[0] / l, ny_ = g[1] / l, nz_ = g[2] / l;
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
      nor[v * 3] = nx_; nor[v * 3 + 1] = ny_; nor[v * 3 + 2] = nz_;
      let occ = 0;
      if (ao > 0) for (let s2 = 1; s2 <= 2; s2++) { const h = (aoDist * s2) / 2; occ += clamp((h - f(x + nx_ * h, y + ny_ * h, z + nz_ * h)) / h, 0, 1) / s2; }
      f(x, y, z);
      const shade = 1 - ao * clamp(occ / 1.5, 0, 1);
      col[v * 3] = CR * shade; col[v * 3 + 1] = CG * shade; col[v * 3 + 2] = CB * shade;
    }
  }
  return { position: pos, normal: nor, color: col, index: nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), stats: { evals, verts: nv, tris: idx.length / 3 } };
}

// ---- bake format: quantised positions (u16 over the bounds), i8 normals, u8 albedo, u16/u32 index.
export function hashSource(src) { let h = 0x811c9dc5; for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
export const sculptHash = (factory) => hashSource(`${SCULPT_VERSION}|${factory.toString()}`);
export function buildSculpt(factory) {
  const spec = factory();
  const m = mesh(spec.sdf, spec);
  return { ...m, bounds: spec.bounds, hash: sculptHash(factory) };
}
export function encode(m) {
  const nv = m.position.length / 3, ni = m.index.length, wide = m.index instanceof Uint32Array;
  const [b0, b1] = m.bounds;
  const head = new TextEncoder().encode(JSON.stringify({ v: SCULPT_VERSION, hash: m.hash, nv, ni, wide, b0, b1, stats: m.stats }));
  const al = (n) => (n + 3) & ~3;
  const o1 = 8 + al(head.length), o2 = o1 + al(nv * 6), o3 = o2 + al(nv * 3), o4 = o3 + al(nv * 3), end = o4 + ni * (wide ? 4 : 2);
  const buf = new ArrayBuffer(end), dv = new DataView(buf);
  dv.setUint32(0, 0x504c4353, true); dv.setUint32(4, head.length, true);
  new Uint8Array(buf, 8, head.length).set(head);
  const P = new Uint16Array(buf, o1, nv * 3), N = new Int8Array(buf, o2, nv * 3), C = new Uint8Array(buf, o3, nv * 3);
  for (let i = 0; i < nv * 3; i++) {
    const a = i % 3;
    P[i] = Math.round(clamp((m.position[i] - b0[a]) / (b1[a] - b0[a]), 0, 1) * 65535);
    N[i] = Math.round(clamp(m.normal[i], -1, 1) * 127);
    C[i] = Math.round(clamp(m.color[i], 0, 1) ** (1 / 2.2) * 255);
  }
  (wide ? new Uint32Array(buf, o4, ni) : new Uint16Array(buf, o4, ni)).set(m.index);
  return buf;
}
export function decode(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x504c4353) throw new Error('not a sculpt bake');
  const hl = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const al = (n) => (n + 3) & ~3, { nv, ni, b0, b1 } = h;
  const o1 = 8 + al(hl), o2 = o1 + al(nv * 6), o3 = o2 + al(nv * 3), o4 = o3 + al(nv * 3);
  const P = new Uint16Array(buf, o1, nv * 3), position = new Float32Array(nv * 3), color = new Float32Array(nv * 3), Cq = new Uint8Array(buf, o3, nv * 3);
  for (let i = 0; i < nv * 3; i++) { const a = i % 3; position[i] = b0[a] + (P[i] / 65535) * (b1[a] - b0[a]); color[i] = (Cq[i] / 255) ** 2.2; }
  return { hash: h.hash, position, normal: new Int8Array(buf, o2, nv * 3), color, index: h.wide ? new Uint32Array(buf, o4, ni) : new Uint16Array(buf, o4, ni), stats: h.stats };
}

// Probe a sculpt for anchor points (teeth rows, eyes, bolts): march from `from` along `dir` until
// the surface is crossed and return the hit point and its outward normal (or null).
export function probe(f, from, dir, maxDist = 20, step = 0.05) {
  const l = Math.hypot(dir[0], dir[1], dir[2]), d = dir.map((v) => v / l);
  let t = 0, prev = f(from[0], from[1], from[2]);
  for (; t < maxDist; t += step) {
    const x = from[0] + d[0] * (t + step), y = from[1] + d[1] * (t + step), z = from[2] + d[2] * (t + step), v = f(x, y, z);
    if ((v < 0) !== (prev < 0)) {
      let a = t, b = t + step;
      for (let i = 0; i < 24; i++) { const m = (a + b) / 2, q = f(from[0] + d[0] * m, from[1] + d[1] * m, from[2] + d[2] * m); if ((q < 0) === (prev < 0)) a = m; else b = m; }
      const p = [from[0] + d[0] * b, from[1] + d[1] * b, from[2] + d[2] * b], e = 0.01;
      const n = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
      const nl = Math.hypot(...n) || 1;
      return { p, n: n.map((v) => v / nl) };
    }
    prev = v;
  }
  return null;
}
// rotate a shape about a pivot (Euler XYZ, radians): pose jaws, tilt horns
export const rotate = (f, pivot, rot) => {
  const ca = Math.cos(-rot[0]), sa = Math.sin(-rot[0]), cb = Math.cos(-rot[1]), sb = Math.sin(-rot[1]), cc = Math.cos(-rot[2]), sc = Math.sin(-rot[2]);
  return (x, y, z) => {
    let px = x - pivot[0], py = y - pivot[1], pz = z - pivot[2], t;
    t = px * cc - py * sc; py = px * sc + py * cc; px = t;
    t = px * cb + pz * sb; pz = -px * sb + pz * cb; px = t;
    t = py * ca - pz * sa; pz = py * sa + pz * ca; py = t;
    return f(px + pivot[0], py + pivot[1], pz + pivot[2]);
  };
};
// overlapping armour plates: rows along `axis` of length `len`, columns around it every `arc`
// radians; each plate stands proud toward its rear edge, seams are grooves.
// round: scalloped feather/scale edges instead of square plates.
// flat > 0 (round only): plateau each scale once its edge distance passes `flat`, and give the free
// edge a rounded lobe, so scales read as shingled plates instead of pyramids
// hard: riveted sheet armour instead of quilted pillows. Each plate is nearly flat (a shallow 40%
// fall from its proud edge), steps sharply over the next one (an overlap shadow), and has a straight
// chamfer `gw` wide at every edge plus an optional rolled lip `rim` just inside it. Pair with a fine,
// low-amplitude hammered() (≤ 0.008), never a 0.025 low-frequency one, which is what inflates plates.
export const plating = ({ len = 1.6, arc = 0.6, lift = 0.07, groove = 0.05, gw = 0.06, center = [0, 0], origin = 0, seed = 3, round = false, jitter = 0, rim = 0, flat = 0, hard = false } = {}) => (x, y, z) => {
  const fz = (z - origin) / len, zi = Math.floor(fz), uz = fz - zi;
  const a = Math.atan2(y - center[1], Math.abs(x - center[0])) / arc + (zi & 1) * 0.5, ai = Math.floor(a), ua = a - ai;
  const sz = Math.min(uz, 1 - uz) * len, sa = Math.min(ua, 1 - ua) * arc * 2;
  const g = groove * Math.max(0, 1 - Math.min(sz, sa) / gw);
  if (round) {
    // shingle: size, lift and row offset vary per scale, and a raised lip sits just inside the edge
    const j1 = h3(zi, ai, 1, seed), j2 = h3(zi, ai, 2, seed), j3 = h3(zi, ai, 3, seed);
    const sc0 = Math.sin(Math.PI * Math.pow(ua, 0.85 + j1 * (jitter || 0.01))), sc = flat ? Math.sqrt(Math.max(0, sc0)) : sc0;
    const sz = 0.78 + (jitter ? j1 * jitter : 0);
    const edge = sc * sz - uz * (0.9 + (jitter ? j2 * jitter * 0.4 : 0));
    const lipPos = Math.min(Math.abs(edge - 0.16), Math.abs(edge - 0.3));
    const rise = flat ? Math.min(1, Math.max(0, edge) / flat) * (1 - 0.15 * Math.max(0, edge)) : Math.max(0, edge);
    return -lift * (1 + (jitter ? j3 * jitter : 0)) * rise
      - 0.02 * j1
      + groove * Math.max(0, 1 - (edge + 0.05) / 0.12)
      + (rim > 0 ? rim * Math.exp(-(lipPos * lipPos) / 0.0016) : 0);
  }
  if (hard) {
    const e = Math.min(sz, sa), bev = Math.max(0, 1 - e / gw);
    const lip = rim > 0 ? rim * Math.exp(-((e - gw * 1.4) ** 2) / (gw * gw * 0.2)) : 0;
    return groove * bev - lip - lift * (1 - 0.6 * uz) - 0.01 * h3(zi, ai, 0, seed);
  }
  return g - lift * (1 - uz) - 0.03 * h3(zi, ai, 0, seed);
};
const smooth01 = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
// Organic overlapping feather-scales (displacement; negative = raised). Cells sit on a jittered,
// row-staggered grid in (z, arc length around an axis through `center`), but each scale is its own
// rounded teardrop of random size, lift, tilt and aspect, larger than its cell so neighbours overlap.
// Height ramps from a buried root to a lifted free edge pointing along `dir` (-1: tips point aft),
// with a crisp drop at the tip and a soft fade at the root; the max over neighbours lays them like
// shingles, so they follow the surface and read as plumage instead of a quilted lattice.
export const featherScales = ({ size = 0.4, lift = 0.03, center = [0, 0], radius = 2, origin = 0, seed = 5, jitter = 0.45, dir = -1, overlap = 1.4, barbs = 0.08 } = {}) => (x, y, z) => {
  const u = (z - origin) / size, v = (Math.atan2(y - center[1], Math.abs(x - center[0])) * radius) / size;
  const ui = Math.floor(u);
  let best = 0;
  for (let du = -2; du <= 2; du++) {
    const ci = ui + du, off = (ci & 1) * 0.5, vi = Math.floor(v - off);
    for (let dv = -1; dv <= 1; dv++) {
      const cj = vi + dv;
      const r1 = h3(ci, cj, 11, seed), r2 = h3(ci, cj, 12, seed), r3 = h3(ci, cj, 13, seed), r4 = h3(ci, cj, 14, seed), r5 = h3(ci, cj, 15, seed);
      const cu = ci + 0.5 + (r1 - 0.5) * jitter, cv = cj + off + 0.5 + (r2 - 0.5) * jitter;
      const sc = (0.75 + r3 * 0.6) * overlap, rot = (r4 - 0.5) * 0.6, asp = 0.75 + r5 * 0.35;
      let a = u - cu, b = v - cv;
      const ca = Math.cos(rot), sa = Math.sin(rot);
      [a, b] = [a * ca - b * sa, a * sa + b * ca];
      const t = (a * dir) / (0.62 * sc), w = b / (0.62 * sc * asp * (0.8 + 0.25 * Math.max(0, t)));
      const e = t * t + w * w;
      if (e >= 1) continue;
      const ramp = 0.3 + 0.7 * smooth01((t + 1) / 1.8);
      const edge = t > 0 ? smooth01((1 - e) / 0.24) : smooth01((1 - e) / 0.7);
      const h = lift * (0.7 + 0.6 * h3(ci, cj, 16, seed)) * ramp * edge * (1 + barbs * Math.sin(w * 18 + r1 * 6));
      if (h > best) best = h;
    }
  }
  return -best;
};
// worn metal colour: dark patina pooled in blotches, and bright scratches cut through it. Returns a
// shape-preserving paint pass (wrap the final sdf).
export const wornMetal = (f, { patina = 0x3a3a30, scratch = 0xb8b0a4, seed = 1, amount = 1 } = {}) => {
  f = paint(f, (x, y, z) => (fbm(x * 1.3, y * 1.3, z * 1.3, 3, seed) - 0.42) * 3.2 * amount, patina);
  return paint(f, (x, y, z) => {
    let m = 0;
    for (let k = 0; k < 3; k++) {
      const a = 1.7 + k * 2.1 + seed, u = x * Math.cos(a) + z * Math.sin(a) + y * 0.3 * k, w = noise3(x * 0.7, y * 0.7, z * 0.7, seed + k);
      const line = Math.abs(Math.sin((u + w * 2.5) * (9 + k * 4)));
      if (w > 0.55) m = Math.max(m, (0.06 - line) / 0.06);
    }
    return m * 0.75 * amount;
  }, scratch);
};

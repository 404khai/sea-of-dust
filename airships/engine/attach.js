import * as THREE from 'three';

// Detached-part check: builds a contact graph between every static mesh of a ship and reports every
// connected component that is not joined to the main body. Two parts touch when a vertex of one lies
// within `tol` of a triangle of the other, or an edge of one pierces a triangle of the other (a post
// sunk into a deck, a spike sunk into a hull). Membranes count as parts so a sail lashed to its spar
// connects them, and each instance of an InstancedMesh (sail spars, studs, battens) is its own part;
// ropes (lines) are ignored and rigging blocks are free by construction. Mark a deliberately free part (a lantern hung on a rope)
// with `mesh.userData.free = true`. `gapM` is the true nearest distance from the group to the body.
// Pass the kit's `ropes` to also check that every rope end made fast to a point lands on the body.
// Pass `contacts: true` to also return every touching pair of parts (`pairs` + `labels`), which is what
// the pose-swept clipping gate diffs against the rest pose.
const _t = new THREE.Triangle(), _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Ray(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export function detachedParts(root, opts = {}) {
  const { tol = 0.02, cell = 0.5, maxSamples = 3000, reach = 3, ropes = [], ropeTol = 0.12, contacts = false } = opts;
  root.updateMatrixWorld(true);
  const parts = [];
  const _m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.free || !o.geometry?.attributes?.position) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    const g = o.geometry, pos = g.attributes.position;
    const tris = g.index ? g.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
    // each instance of an InstancedMesh (spars riding a sail, studs, battens) is its own part
    const n = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < n; k++) {
      const m = o.isInstancedMesh ? (o.getMatrixAt(k, _m), _m.premultiply(o.matrixWorld)) : o.matrixWorld;
      if (o.isInstancedMesh && Math.abs(m.determinant()) < 1e-12) continue;
      const verts = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { _p.fromBufferAttribute(pos, i).applyMatrix4(m); verts[i * 3] = _p.x; verts[i * 3 + 1] = _p.y; verts[i * 3 + 2] = _p.z; }
      parts.push({ mesh: o, verts, tris, inst: o.isInstancedMesh ? k : undefined });
    }
  });
  const C = (x) => Math.floor(x / cell), key = (x, y, z) => (x + 2048) * 16777216 + (y + 2048) * 4096 + (z + 2048);
  const grid = new Map();
  parts.forEach((P, pi) => {
    const v = P.verts;
    for (let t = 0; t + 2 < P.tris.length; t += 3) {
      const a = P.tris[t] * 3, b = P.tris[t + 1] * 3, c = P.tris[t + 2] * 3;
      const x0 = C(Math.min(v[a], v[b], v[c]) - tol), x1 = C(Math.max(v[a], v[b], v[c]) + tol);
      const y0 = C(Math.min(v[a + 1], v[b + 1], v[c + 1]) - tol), y1 = C(Math.max(v[a + 1], v[b + 1], v[c + 1]) + tol);
      const z0 = C(Math.min(v[a + 2], v[b + 2], v[c + 2]) - tol), z1 = C(Math.max(v[a + 2], v[b + 2], v[c + 2]) + tol);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        const k = key(x, y, z); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(pi, t);
      }
    }
  });
  const tri = (qi, t) => { const Q = parts[qi], v = Q.verts, a = Q.tris[t] * 3, b = Q.tris[t + 1] * 3, c = Q.tris[t + 2] * 3; _t.a.set(v[a], v[a + 1], v[a + 2]); _t.b.set(v[b], v[b + 1], v[b + 2]); _t.c.set(v[c], v[c + 1], v[c + 2]); };
  // nearest triangle of a part accepted by `ok` to point (x,y,z), searching rings of cells out to `rad`
  const nearest = (x, y, z, ok, rad = 0) => {
    let best = Infinity, who = -1; _p.set(x, y, z);
    const cx = C(x), cy = C(y), cz = C(z), R = Math.ceil(rad / cell);
    for (let r = 0; r <= R; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        const l = grid.get(key(cx + i, cy + j, cz + k)); if (!l) continue;
        for (let n = 0; n < l.length; n += 2) {
          if (!ok(l[n])) continue;
          tri(l[n], l[n + 1]); _t.closestPointToPoint(_p, _q); const d = _q.distanceTo(_p);
          if (d < best) { best = d; who = l[n]; }
        }
      }
      if (best <= r * cell) break;
    }
    return { d: best, who };
  };
  // first triangle of another part pierced by segment a-b
  const pierce = (pi, a, b) => {
    const len = a.distanceTo(b); if (len < 1e-6) return -1;
    _r.origin.copy(a); _r.direction.subVectors(b, a).divideScalar(len);
    const seen = new Set(), steps = Math.ceil(len / (cell * 0.5));
    for (let s = 0; s <= steps; s++) {
      _q.copy(a).addScaledVector(_r.direction, (len * s) / steps);
      const k = key(C(_q.x), C(_q.y), C(_q.z)); if (seen.has(k)) continue; seen.add(k);
      const l = grid.get(k); if (!l) continue;
      for (let n = 0; n < l.length; n += 2) {
        if (l[n] === pi) continue;
        tri(l[n], l[n + 1]);
        const hit = _r.intersectTriangle(_t.a, _t.b, _t.c, false, _p);
        if (hit && hit.distanceTo(a) <= len) return l[n];
      }
    }
    return -1;
  };
  const parent = parts.map((_, i) => i), find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  // touching pairs are recorded as well as the union: the clip gate diffs them across poses
  const touched = contacts ? new Set() : null;
  const idOf = (i) => parts[i].inst !== undefined ? `${i}#${parts[i].inst}` : `${i}`;
  const join = (a, b) => { if (touched) { const x = idOf(a), y = idOf(b); touched.add(x < y ? `${x}|${y}` : `${y}|${x}`); } a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  parts.forEach((P, pi) => {
    const v = P.verts, n = v.length / 3, stride = Math.max(1, Math.floor(n / maxSamples));
    for (let i = 0; i < n; i += stride) { const r = nearest(v[i * 3], v[i * 3 + 1], v[i * 3 + 2], (q) => q !== pi); if (r.d <= tol) join(pi, r.who); }
    const nt = P.tris.length / 3, ts = Math.max(1, Math.floor(nt / maxSamples));
    for (let t = 0; t < nt; t += ts) for (let e = 0; e < 3; e++) {
      const i = P.tris[t * 3 + e] * 3, j = P.tris[t * 3 + ((e + 1) % 3)] * 3;
      _a.set(v[i], v[i + 1], v[i + 2]); _b.set(v[j], v[j + 1], v[j + 2]);
      const q = pierce(pi, _a, _b); if (q >= 0) join(pi, q);
    }
  });
  // contacts-only callers (the clip gate) do not need the component pass or the gap distances
  if (contacts && opts.contactsOnly) {
    return { parts: parts.length, groups: 0, detached: [], pairs: [...touched], labels: parts.map((P, i) => ({ id: idOf(i), kind: P.mesh.geometry.type, src: P.mesh.userData.src || P.mesh.name || '?', mat: P.mesh.material?.name || P.mesh.material?.type || '' })) };
  }
  const groups = new Map();
  parts.forEach((P, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  const tcount = (g) => g.reduce((s, i) => s + parts[i].tris.length, 0);
  const list = [...groups.values()].sort((a, b) => tcount(b) - tcount(a));
  const mainRoot = find(list[0][0]);
  const detached = list.slice(1).map((g) => {
    const box = new THREE.Box3();
    let gap = Infinity;
    for (const i of g) {
      const v = parts[i].verts, n = v.length / 3, stride = Math.max(1, Math.floor(n / 300));
      for (let k = 0; k < n; k++) box.expandByPoint(_a.set(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]));
      for (let k = 0; k < n; k += stride) gap = Math.min(gap, nearest(v[k * 3], v[k * 3 + 1], v[k * 3 + 2], (q) => find(q) === mainRoot, reach).d);
    }
    const meshes = g.map((i) => parts[i].mesh);
    return {
      parts: meshes.length,
      gapM: Number.isFinite(gap) ? +gap.toFixed(3) : null,
      center: box.getCenter(new THREE.Vector3()).toArray().map((x) => +x.toFixed(2)),
      size: box.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(2)),
      kinds: [...new Set(meshes.map((m) => m.geometry.type))],
      src: [...new Set(meshes.map((m) => m.userData.src || m.name || '?'))].slice(0, 4),
    };
  });
  // rope ends made fast to a fixed point (not to a sail) must land on the body: a rope belayed to
  // thin air hangs its rigging block in mid-air beside the hull
  for (const r of ropes) if (!r.free) for (const e of [r.a, r.b]) {
    if (!(Array.isArray(e) || e?.isVector3)) continue;
    const w = root.localToWorld(Array.isArray(e) ? new THREE.Vector3(...e) : e.clone());
    const { d } = nearest(w.x, w.y, w.z, (q) => find(q) === mainRoot, reach);
    if (d > ropeTol) detached.push({ parts: 0, rope: true, gapM: Number.isFinite(d) ? +d.toFixed(3) : null, center: w.toArray().map((x) => +x.toFixed(2)), size: [0, 0, 0], kinds: ['rope end'], src: [r.src || '?'] });
  }
  const out = { parts: parts.length, groups: list.length, detached };
  if (touched) {
    out.pairs = [...touched];
    out.labels = parts.map((P, i) => ({ id: idOf(i), kind: P.mesh.geometry.type, src: P.mesh.userData.src || P.mesh.name || '?', mat: P.mesh.material?.name || P.mesh.material?.type || '' }));
  }
  return out;
}

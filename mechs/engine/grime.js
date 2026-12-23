import * as THREE from 'three';

// Per-vertex cavity + curvature channels, the browser-only stand-in for the reference skill's baked
// UV1 cavity-AO / bevel-wear atlas (Law 3.1). Cavity is concave-ness (seams, blocked corners, the
// inside of a mount), curvature is convex-ness (plate edges, bevels, bolt crowns). Both are computed
// once at build time from the geometry itself, so grime follows the form instead of a texture seam.

export function applyCavity(geometry, { posScale = 1.6, edgeScale = 2.4 } = {}) {
  const pos = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  const idx = geometry.index;
  const n = pos.count;
  const cav = new Float32Array(n * 2);
  if (!nrm) geometry.computeVertexNormals();

  const key = (i) => {
    const s = 1e3 / posScale;
    return `${Math.round(pos.getX(i) * s)},${Math.round(pos.getY(i) * s)},${Math.round(pos.getZ(i) * s)}`;
  };
  // adjacency over merged positions so split vertices (non-indexed geometry) still see neighbours
  const byPos = new Map();
  for (let i = 0; i < n; i++) {
    const k = key(i);
    if (!byPos.has(k)) byPos.set(k, []);
    byPos.get(k).push(i);
  }
  const hash = new Map();
  const addEdge = (a, b) => {
    const ka = key(a), kb = key(b);
    if (ka === kb) return;
    const h = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    if (hash.has(h)) return;
    hash.set(h, 1);
    (cavinity[ka] || (cavinity[ka] = new Set())).add(kb);
    (cavinity[kb] || (cavinity[kb] = new Set())).add(ka);
  };
  const cavinity = {};
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      addEdge(a, b); addEdge(b, c); addEdge(c, a);
    }
  } else {
    for (let i = 0; i < n; i += 3) { addEdge(i, i + 1); addEdge(i + 1, i + 2); addEdge(i + 2, i); }
  }

  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = key(i);
    const nb = cavinity[k];
    if (!nb || !nb.size) { cav[i * 2 + 1] = 0.5; continue; }
    pa.fromBufferAttribute(pos, i);
    nn.fromBufferAttribute(nrm, i).normalize();
    let sum = 0, count = 0;
    for (const kb of nb) {
      const j = byPos.get(kb)[0];
      pb.fromBufferAttribute(pos, j);
      const d = pb.clone().sub(pa).normalize();
      sum += nn.dot(d);
      count++;
    }
    const curv = sum / count;
    // curv < 0: neighbours fall behind the tangent plane -> convex edge. curv > 0 -> concave seam.
    cav[i * 2] = Math.max(0, Math.min(1, curv * posScale));
    cav[i * 2 + 1] = Math.max(0, Math.min(1, -curv * edgeScale));
  }
  geometry.setAttribute('aCav', new THREE.BufferAttribute(cav, 2));
  return geometry;
}

export function markCavity(root) {
  root.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.attributes.aCav && !o.userData.noCavity) {
      applyCavity(o.geometry);
    }
  });
  return root;
}

// Instanced parts (bolt rows, rivets, lattice) share one geometry: give them a flat "all edge" set so
// the shader still picks up wear on the crowns.
export function flatCavity(geometry, cavity = 0.4, edge = 0.7) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = cavity; a[i * 2 + 1] = edge; }
  geometry.setAttribute('aCav', new THREE.BufferAttribute(a, 2));
  return geometry;
}

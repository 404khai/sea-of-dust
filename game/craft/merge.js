import * as THREE from 'three';

// Draw-call diet for racing: a sculpted ship is 120-450 separate meshes, which is fine for the wind
// tunnel's single hero but not for seven ships plus their shadow pass. Static meshes (everything but
// cloth membranes, instanced spars/blocks/rig bones and rope lines, which update each frame) are
// baked into the ship-root frame and merged into one mesh per material.
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map(), victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.membrane || Array.isArray(o.material) || o.morphTargetInfluences) return;
    const g = o.geometry;
    if (!g?.attributes?.position) return;
    const names = Object.keys(g.attributes).sort().join(',');
    const key = `${o.material.uuid}|${names}|${o.castShadow ? 1 : 0}`;
    if (!groups.has(key)) groups.set(key, { mat: o.material, list: [], cast: o.castShadow, names: Object.keys(g.attributes) });
    groups.get(key).list.push(o);
  });
  let before = 0, after = 0;
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const G of groups.values()) {
    before += G.list.length;
    if (G.list.length < 2) { after++; continue; }
    let nv = 0, ni = 0;
    for (const o of G.list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const attrs = {};
    for (const n of G.names) { const a = G.list[0].geometry.attributes[n]; attrs[n] = new Float32Array(nv * a.itemSize); }
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0, ok = true;
    for (const o of G.list) {
      const g = o.geometry; m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m);
      const flip = m.determinant() < 0;
      for (const n of G.names) {
        const a = g.attributes[n], out = attrs[n], s = a.itemSize;
        if (!a || a.itemSize !== G.list[0].geometry.attributes[n].itemSize) { ok = false; break; }
        for (let i = 0; i < a.count; i++) {
          if (n === 'position') { v.fromBufferAttribute(a, i).applyMatrix4(m); out[(vo + i) * 3] = v.x; out[(vo + i) * 3 + 1] = v.y; out[(vo + i) * 3 + 2] = v.z; }
          else if (n === 'normal') { v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize(); out[(vo + i) * 3] = v.x; out[(vo + i) * 3 + 1] = v.y; out[(vo + i) * 3 + 2] = v.z; }
          else for (let c = 0; c < s; c++) out[(vo + i) * s + c] = a.getComponent(i, c);
        }
      }
      if (!ok) break;
      const cnt = g.index ? g.index.count : g.attributes.position.count;
      for (let k = 0; k < cnt; k += 3) {
        const a = g.index ? g.index.getX(k) : k, b = g.index ? g.index.getX(k + 1) : k + 1, c = g.index ? g.index.getX(k + 2) : k + 2;
        index[io++] = vo + a; index[io++] = vo + (flip ? c : b); index[io++] = vo + (flip ? b : c);
      }
      vo += g.attributes.position.count;
    }
    if (!ok) { after += G.list.length; continue; }
    const geo = new THREE.BufferGeometry();
    for (const n of G.names) { const a0 = G.list[0].geometry.attributes[n]; geo.setAttribute(n, new THREE.BufferAttribute(attrs[n], a0.itemSize, n === 'position' || n === 'normal' ? false : a0.normalized)); }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, G.mat);
    mesh.castShadow = G.cast; mesh.receiveShadow = true; mesh.userData.merged = true;
    root.add(mesh);
    for (const o of G.list) victims.push(o);
    after++;
  }
  for (const o of victims) { o.parent?.remove(o); o.geometry.dispose(); }
  // empty groups left behind
  const empty = []; root.traverse((o) => { if (o !== root && o.type === 'Group' && o.children.length === 0) empty.push(o); }); for (const o of empty) o.parent?.remove(o);
  return { before, after };
}

// Vertex-clustering LOD: snap vertices to a grid of `cell` metres, keep one vertex per occupied
// cell, drop collapsed triangles. Crude up close, invisible at the 250 m+ where rivals use it.
export function clusterLOD(geo, cell) {
  const P = geo.attributes.position, idx = geo.index, names = Object.keys(geo.attributes);
  const map = new Map(), remap = new Int32Array(P.count), reps = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)}`;
    let r = map.get(k); if (r === undefined) { r = reps.length; map.set(k, r); reps.push(i); }
    remap[i] = r;
  }
  const tri = [];
  const cnt = idx ? idx.count : P.count;
  for (let t = 0; t < cnt; t += 3) {
    const a = remap[idx ? idx.getX(t) : t], b = remap[idx ? idx.getX(t + 1) : t + 1], c = remap[idx ? idx.getX(t + 2) : t + 2];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  for (const n of names) {
    const a = geo.attributes[n], s = a.itemSize, out = new Float32Array(reps.length * s);
    reps.forEach((src, i) => { for (let c = 0; c < s; c++) out[i * s + c] = a.getComponent(src, c); });
    g.setAttribute(n, new THREE.BufferAttribute(out, s, a.normalized));
  }
  g.setIndex(reps.length > 65535 ? new THREE.Uint32BufferAttribute(tri, 1) : new THREE.Uint16BufferAttribute(tri, 1));
  g.boundingSphere = geo.boundingSphere?.clone() ?? null;
  return g;
}

// Builds a far LOD for every merged mesh of a ship; setLOD(far) swaps geometries.
export function shipLOD(root, cell = 0.45) {
  const items = [];
  let hi = 0, lo = 0;
  root.traverse((o) => {
    if (!o.userData.merged) return;
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    if (n < 3000) return;
    const low = clusterLOD(o.geometry, cell);
    hi += n; lo += low.index.count / 3;
    items.push({ o, high: o.geometry, low });
  });
  // far away the rigging lines and pennants are sub-pixel: skip their draw calls
  const minor = []; root.traverse((o) => { if (o.isLine || o.isLineSegments || (o.userData.membrane && o.name === 'pennant')) minor.push(o); });
  let far = false;
  return { hi, lo, set(f) { if (f === far) return; far = f; for (const it of items) it.o.geometry = f ? it.low : it.high; for (const o of minor) o.visible = !f; } };
}

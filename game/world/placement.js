import * as THREE from 'three';
import { COURSE, courseAt, CONTROL, HALF } from './course.js';
import { mulberry } from './noise.js';

// Places the landmark set along the course: sandstone arches spanning the canyon legs (each one
// frames a gate), cloth banner lines strung rim to rim, a hoodoo pillar field, the half-buried
// skeleton (its ribcage straddles the course), the temple ruins, a low-poly arch on the dune leg
// and boulder clusters in the open dunes. Colliders go into a coarse spatial hash for the physics.

export async function placeLandmarks(scene, terrain, gates) {
  let L = null;
  try { L = await import('./landmarks.js'); } catch (e) { console.warn('landmarks module missing', e.message); }
  const colliders = [], banners = [], grid = new Map(), CS = 200, groups = [];
  const rnd = mulberry(11);
  const add = (res, x, z, yaw, sink = 0, y = null) => {
    if (!res) return;
    const g = res.group;
    g.position.set(x, (y ?? terrain.heightAt(x, z)) - sink, z); g.rotation.y = yaw;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g); g.updateMatrixWorld(true); groups.push(g);
    for (const c of res.colliders || []) {
      const w = c.type === 'sphere' ? { type: 'sphere', c: new THREE.Vector3(...c.c).applyMatrix4(g.matrixWorld), r: c.r }
        : { type: 'capsule', a: new THREE.Vector3(...c.a).applyMatrix4(g.matrixWorld), b: new THREE.Vector3(...c.b).applyMatrix4(g.matrixWorld), r: c.r };
      colliders.push(w);
      const pts = w.type === 'sphere' ? [w.c] : [w.a, w.b, w.a.clone().lerp(w.b, 0.5)];
      const keys = new Set();
      for (const p of pts) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) keys.add(`${Math.floor(p.x / CS) + dx},${Math.floor(p.z / CS) + dz}`);
      for (const k of keys) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(w); }
    }
  };
  const kindAt = (s) => CONTROL[courseAt(s).seg][3];
  const yawAt = (c) => Math.atan2(c.tx, c.tz);
  if (L) {
    // arches over canyon gates (every other canyon gate), each framing the gate ring
    const canyonGates = gates.list.filter((g) => kindAt(g.s) === 'canyon');
    canyonGates.forEach((g, k) => {
      if (k % 2) return;
      const c = courseAt(g.s);
      const floor = terrain.heightAt(c.x, c.z);
      add(L.buildArch({ span: 330, height: 230, thickness: 46, seed: 3 + k, style: 'red' }), c.x, c.z, yawAt(c), 0, floor);
    });
    // banners strung across the canyon rims between arches
    if (L.BannerLine) for (const g of canyonGates) {
      for (const off of [-140, 150]) {
        const c = courseAt(g.s + off), px = -c.tz, pz = c.tx;
        const a = new THREE.Vector3(c.x + px * 150, 0, c.z + pz * 150), b = new THREE.Vector3(c.x - px * 150, 0, c.z - pz * 150);
        const ha = terrain.heightAt(a.x, a.z), hb = terrain.heightAt(b.x, b.z), fl = terrain.heightAt(c.x, c.z);
        if (Math.min(ha, hb) - fl < 50) continue;
        a.y = Math.min(ha, hb) - 6; b.y = a.y;
        const line = new L.BannerLine(a, b, { count: 6, length: 26, width: 8, seed: banners.length + 1, colors: [0xd2532e, 0xe8823a, 0xb8352a, 0xf0b060] });
        scene.add(line.object3d); line.anchorMid = a.clone().lerp(b, 0.5); banners.push(line);
      }
    }
    // pillar field and boulders along the 'pillars' leg
    for (let s = 0; s < COURSE.length; s += 90) {
      const k = kindAt(s);
      if (k !== 'pillars' && !(k === 'dune' && rnd() < 0.15)) continue;
      const c = courseAt(s);
      for (const side of [-1, 1]) {
        if (rnd() < 0.35) continue;
        const lat = side * (110 + rnd() * 320), x = c.x - c.tz * lat, z = c.z + c.tx * lat;
        if (k === 'pillars') add(L.buildPillar({ height: 90 + rnd() * 110, radius: 14 + rnd() * 14, seed: Math.floor(s) }), x, z, rnd() * 6, 4);
        else add(L.buildRockCluster({ radius: 30 + rnd() * 30, seed: Math.floor(s) }), x, z, rnd() * 6, 2);
      }
    }
    // skeleton straddling the course, ruins on the ruins leg, a low-poly arch on the open dunes
    // centre the big walk-through landmarks midway between two gates so a gate ring never sits inside them
    const find = (kind, f = 0.5) => {
      const P = COURSE.pts.filter((p) => CONTROL[p.seg][3] === kind), p0 = P[Math.floor(P.length * f)];
      const G = gates.list, k = G.findIndex((g, i) => g.s <= p0.s && (G[i + 1]?.s ?? COURSE.length) > p0.s);
      const s = (G[k].s + (G[k + 1]?.s ?? COURSE.length)) / 2, c = courseAt(s);
      return { x: c.x, z: c.z, tx: c.tx, tz: c.tz };
    };
    const sk = find('skeleton', 0.45); if (sk) add(L.buildSkeleton({ length: 340, seed: 2 }), sk.x, sk.z, Math.atan2(sk.tx, sk.tz), 10);
    const ru = find('ruins', 0.4); if (ru) add(L.buildRuins({ width: 190, depth: 260, seed: 4 }), ru.x, ru.z, Math.atan2(ru.tx, ru.tz), 2);
    const du = find('dune', 0.3); if (du) add(L.buildArch({ span: 240, height: 170, thickness: 36, seed: 9, style: 'lowpoly' }), du.x, du.z, Math.atan2(du.tx, du.tz), 6);
    for (let i = 0; i < 26; i++) {
      const x = (rnd() - 0.5) * HALF * 1.7, z = (rnd() - 0.5) * HALF * 1.7;
      let ok = true; for (let k = 0; k < COURSE.pts.length; k += 6) { const p = COURSE.pts[k]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < 160 * 160) { ok = false; break; } }
      if (ok && terrain.rockAt(x, z) < 0.2) add(L.buildRockCluster({ radius: 25 + rnd() * 40, seed: 100 + i }), x, z, rnd() * 6, 2);
    }
  }
  const tmp = [0, 0, 0];
  const addCollider = (w) => {
    colliders.push(w);
    const pts = w.type === 'sphere' ? [w.c] : [w.a, w.b, w.a.clone().lerp(w.b, 0.5)];
    const keys = new Set();
    for (const p of pts) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) keys.add(`${Math.floor(p.x / CS) + dx},${Math.floor(p.z / CS) + dz}`);
    for (const k of keys) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(w); }
  };
  return {
    colliders, banners, addCollider,
    collidersNear(x, z) { return grid.get(`${Math.floor(x / CS)},${Math.floor(z / CS)}`) || []; },
    cull(cam, far = 3000) { for (const g of groups) g.visible = g.position.distanceToSquared(cam) < far * far; for (const b of banners) b.object3d.visible = b.anchorMid.distanceToSquared(cam) < far * far; },
    step(dt, windFn, cam) {
      for (const b of banners) { b._skip = (b._skip || 0) + 1; if (!b.object3d.visible || (cam && b.anchorMid.distanceToSquared(cam) > 1200 * 1200 && b._skip % 4)) continue; b.step(dt, windFn); }
      void tmp;
    },
  };
}

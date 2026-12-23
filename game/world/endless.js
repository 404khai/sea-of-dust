import * as THREE from 'three';
import { fbm, vnoise, smooth, mulberry } from './noise.js';
import { PALETTE } from './atmosphere.js';
import { buildArch, buildRockCluster, buildRuins, buildSkeleton } from './landmarks.js';

// Endless province: an analytic dune field that never runs out, baked into a camera-following mesh a
// tile at a time, with hazards spawned ahead of the ship and retired behind it. The height function is
// the single source of truth for both the physics and the mesh, so what you see is what you hit.

const SAND = new THREE.Color(PALETTE.sand), SAND2 = new THREE.Color(PALETTE.sand2), LEE = new THREE.Color(PALETTE.sandLee);
const CREST = new THREE.Color(PALETTE.crest), ROCK1 = new THREE.Color(PALETTE.rock1), ROCK2 = new THREE.Color(PALETTE.rock2), PALE = new THREE.Color(PALETTE.pale);
const ridge = (s) => { const f = s - Math.floor(s); return f < 0.72 ? (f / 0.72) ** 1.7 : (1 - (f - 0.72) / 0.28) ** 1.25; };

// dunes that keep going: a wandering ridge field plus long swells, all from cheap deterministic noise
export function heightAt(x, z, t = 0) {
  const warp = fbm(x * 0.0018 + t * 0.01, z * 0.0018, 3, 5) * 2.4;
  const a = (x * 0.8 - z * 0.6) * 0.0052 + warp;
  const b = (x * 0.35 + z * 0.94) * 0.0030 + Math.sin(a * 1.7) * 0.8;
  const du = ridge(a) * (0.65 + 0.35 * vnoise(x * 0.0027, z * 0.0019, 9)) + 0.55 * ridge(b + 0.37);
  const swell = 16 * fbm(x * 0.00035, z * 0.00035, 3, 11);
  const mesa = smooth(0.62, 0.74, fbm(x * 0.00075, z * 0.00075, 4, 1) * 0.5 + 0.5);
  const step = 16, f = (mesa * (120 + 40 * fbm(x * 0.0016, z * 0.0016, 3, 7))) / step;
  const plateau = step * (Math.floor(f) + smooth(0.45, 0.95, f - Math.floor(f))) * mesa;
  return 10 + swell + du * 19 * (1 - 0.75 * mesa) + plateau;
}

export function normalAt(x, z, out) {
  const e = 3;
  const hx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), hz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return out.set(-hx, 1, -hz).normalize();
}

export class EndlessTerrain {
  constructor(scene, { size = 2600, grid = 192, tile = 40 } = {}) {
    this.size = size; this.grid = grid; this.tile = tile;
    this.origin = new THREE.Vector3();
    const g = new THREE.BufferGeometry();
    const n = (grid + 1) * (grid + 1);
    this.pos = new Float32Array(n * 3);
    const idx = [];
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
      const a0 = j * (grid + 1) + i, b = a0 + 1, c = a0 + grid + 1, d = c + 1;
      if ((i + j) & 1) idx.push(a0, c, b, b, c, d); else idx.push(a0, c, d, a0, d, b);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false }));
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this._n = new THREE.Vector3();
    this.lastBuild = -1;
    this.rebuild(0, 0);
  }

  // bake the tile under the camera: heights, normals and vertex colours from the analytic field
  rebuild(cx, cz) {
    const t0 = performance.now();
    const G = this.grid, n = G + 1, half = this.size / 2, stepSize = this.size / G;
    this.origin.set(Math.round(cx / this.tile) * this.tile, 0, Math.round(cz / this.tile) * this.tile);
    const pos = this.pos, col = this.mesh.geometry.attributes.color.array;
    const c = new THREE.Color();
    for (let j = 0; j < n; j++) {
      const z = this.origin.z - half + j * stepSize;
      for (let i = 0; i < n; i++) {
        const x = this.origin.x - half + i * stepSize, o = (j * n + i) * 3;
        const h = heightAt(x, z);
        pos[o] = x; pos[o + 1] = h; pos[o + 2] = z;
        normalAt(x, z, this._n);
        const slope = 1 - this._n.y;
        const rock = smooth(0.16, 0.5, slope);
        const dune = vnoise(x * 0.004, z * 0.004, 3);
        c.copy(SAND).lerp(SAND2, smooth(0.3, 0.8, vnoise(x * 0.004, z * 0.004, 7)) * 0.8).lerp(LEE, rock * 0.5).lerp(CREST, dune * 0.25);
        c.lerp(ROCK1, rock * 0.75);
        c.lerp(ROCK2, smooth(0.55, 0.95, rock) * 0.6);
        c.lerp(PALE, smooth(0.6, 0.9, fbm(x * 0.006, z * 0.006, 2, 3)) * 0.25);
        col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.buildMs = performance.now() - t0;
  }

  heightAt(x, z) { return heightAt(x, z); }
  normalAt(x, z, out) { return normalAt(x, z, out); }
  rockAt() { return 0; }

  follow(cam) {
    if (Math.abs(cam.x - this.origin.x) > this.tile || Math.abs(cam.z - this.origin.z) > this.tile) this.rebuild(cam.x, cam.z);
  }
}

// Hazards placed ahead of the heading and retired behind. Everything comes from the landmark vocabulary
// already in the game, scaled up so it reads from a ship doing 250 km/h.
export class EndlessHazards {
  constructor(scene, terrain, { gates, seed = 91 } = {}) {
    this.scene = scene; this.terrain = terrain; this.gates = gates;
    this.rnd = mulberry(seed);
    this.items = [];
    this.next = 0;
    this.ahead = 2400; this.behind = 700;
    this.rays = [];
  }

  spawnAlong(x, z, heading, distance) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    while (this.next < distance + this.ahead) {
      const s = this.next;
      const lat = (this.rnd() - 0.5) * 520;
      const px = x + fx * (s - distance) + rx * lat, pz = z + fz * (s - distance) + rz * lat;
      const pick = this.rnd();
      const kind = pick < 0.34 ? 'spires' : pick < 0.55 ? 'arch' : pick < 0.72 ? 'ruins' : pick < 0.86 ? 'ribs' : 'gate';
      this.add(kind, px, pz, heading);
      this.next += 150 + this.rnd() * 130;
    }
  }

  add(kind, x, z, heading) {
    const y = this.terrain.heightAt(x, z);
    let obj = null;
    if (kind === 'arch') obj = buildArch({ span: 300 + this.rnd() * 120, height: 200 + this.rnd() * 80, thickness: 40, seed: (this.rnd() * 1e4) | 0, style: 'red' });
    else if (kind === 'ruins') obj = buildRuins({ width: 170, depth: 240, seed: (this.rnd() * 1e4) | 0 });
    else if (kind === 'ribs') obj = buildSkeleton({ length: 320, seed: (this.rnd() * 1e4) | 0 });
    else if (kind === 'spires') obj = buildRockCluster({ radius: 34 + this.rnd() * 40, seed: (this.rnd() * 1e4) | 0 });
    const group = new THREE.Group();
    if (obj?.group) { group.add(obj.group); group.position.set(x, y - 2, z); group.rotation.y = heading + (this.rnd() - 0.5) * 0.7; group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.scene.add(group); }
    // a gate ring floating over every obstacle so there is always a line to fly
    let ring = null;
    if (kind === 'gate' || this.rnd() < 0.5) {
      const R = 52;
      ring = new THREE.Mesh(new THREE.TorusGeometry(R, 3.2, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffc46a, emissive: 0x7a4a10, emissiveIntensity: 1.5, roughness: 0.6, flatShading: true }));
      ring.position.set(x, Math.max(y + 70, this.terrain.heightAt(x, z) + 70), z);
      ring.rotation.y = heading;
      ring.castShadow = false;
      this.scene.add(ring);
    }
    this.items.push({ kind, x, z, group, ring, passed: false });
  }

  // gates are scored when the ship flies through the plane of the ring near its centre
  update(x, z, heading, cb) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const it of this.items) {
      if (!it.ring || it.passed) continue;
      const dx = x - it.ring.position.x, dz = z - it.ring.position.z, dy = Math.abs(it.ring.position.y - (this.lastY ?? 0));
      const along = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      if (along > -8 && along < 40 && lat < 60 && dy < 70) { it.passed = true; cb?.(it); }
      else if (!it.ring.userData.glow) { it.ring.userData.glow = true; it.ring.material.emissiveIntensity = 0.6; }
    }
    // retire what is behind us
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const d = (it.x - x) * fx + (it.z - z) * fz;
      if (d < -this.behind || Math.hypot(it.x - x, it.z - z) > 4200) {
        if (it.group) { this.scene.remove(it.group); it.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
        if (it.ring) { this.scene.remove(it.ring); it.ring.geometry.dispose(); it.ring.material.dispose(); }
        this.items.splice(i, 1);
      }
    }
  }
}

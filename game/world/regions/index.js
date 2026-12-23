import * as THREE from 'three';
import { PALETTE } from '../atmosphere.js';

// Regions: named biomes placed around the ring of desert the course runs on. Each carries its own
// palette, haze, sky and ground style; the terrain shader blends between them through a mask texture
// and the atmosphere blends the same weights at the camera. Props (trees, ice, ruins, glow) live in
// ./<id>.js, one module per region, built through buildProps().

export const REGIONS = [
  {
    id: 'dunes', name: 'The Red Reach', cx: 0, cz: 0, r: 0, // the default: everywhere the others are not
    ground: 'sand',
    palette: PALETTE,
    fog: { density: 0.00042, scale: 170 },
    sky: { zenith: 0x2468c8, horizon: 0xe8cfa2, haze: 0xe9c99a, hazeSun: 0xffe0a8 },
    light: { sun: 3.4, sunCol: 0xffe4b8, hemi: 0.9, hemiSky: 0xbcd4ff, hemiGround: 0xc08a58, bounce: 0.55 },
  },
  {
    id: 'sunken', name: 'Sunken City', cx: -2150, cz: 1400, r: 720, basin: 150,
    ground: 'stone',
    palette: {
      sand: 0x6f6a56, sand2: 0x565243, sandLee: 0x3d3a2f, crest: 0x8f8a6e,
      rock1: 0x6b5f46, rock2: 0x4a4436, rock3: 0x8a7d5c, pale: 0xb9ae8a,
      haze: 0x4a5a52, hazeSun: 0xffe2a0, storm: 0x6a6250, zenith: 0x1b3b46, horizon: 0x7a8f74,
    },
    fog: { density: 0.0016, scale: 120 },
    sky: { zenith: 0x123039, horizon: 0x5f7a6a, haze: 0x415a52, hazeSun: 0xffd9a0 },
    light: { sun: 1.5, sunCol: 0xffd9a8, hemi: 0.55, hemiSky: 0x8fd8c8, hemiGround: 0x2e3a2c, bounce: 0.35 },
    props: 'sunken',
  },
  {
    id: 'forest', name: 'Green Hollow', cx: 2050, cz: -1650, r: 680,
    ground: 'forest',
    palette: {
      sand: 0x4d6b32, sand2: 0x3a5527, sandLee: 0x24391a, crest: 0x7fa050,
      rock1: 0x5a5a44, rock2: 0x3f4433, rock3: 0x6e7050, pale: 0x9aa878,
      haze: 0x8fae7a, hazeSun: 0xd8f0a0, storm: 0x6b7a52, zenith: 0x2f6a8c, horizon: 0xbcd6a0,
    },
    fog: { density: 0.0011, scale: 150 },
    sky: { zenith: 0x2a6788, horizon: 0xc4dca8, haze: 0x93b184, hazeSun: 0xe8ffc0 },
    light: { sun: 2.2, sunCol: 0xd8f0b0, hemi: 1.1, hemiSky: 0xa8e0a0, hemiGround: 0x3c5030, bounce: 0.45 },
    props: 'forest',
  },
  {
    id: 'ice', name: 'White Waste', cx: 2100, cz: 1650, r: 700,
    ground: 'ice',
    palette: {
      sand: 0xdcecf6, sand2: 0xc2dcec, sandLee: 0x9fc4dc, crest: 0xf4fbff,
      rock1: 0x8fb6cc, rock2: 0x6d93ab, rock3: 0xb6d4e4, pale: 0xeaf6ff,
      haze: 0xc9dced, hazeSun: 0xfff0d0, storm: 0xb8c8d8, zenith: 0x1f4f8f, horizon: 0xd8e8f4,
    },
    fog: { density: 0.0009, scale: 190 },
    sky: { zenith: 0x1d4a86, horizon: 0xdcecf8, haze: 0xc6dbee, hazeSun: 0xfff2d8 },
    light: { sun: 2.6, sunCol: 0xfff2e0, hemi: 1.0, hemiSky: 0xbcdcff, hemiGround: 0x8fa8bc, bounce: 0.6 },
    props: 'ice',
  },
];

// The hazard zone: a ring of sand tornadoes in the south-west quadrant, no palette of its own.
export const TORNADO_FIELD = { cx: -1750, cz: -1750, r: 760, count: 7 };

export const BIOMES = REGIONS.filter((r) => r.r > 0);

// blend weights at a world position: w = 1 inside the core, 0 outside the rim, smooth at the edge
export function regionWeights(x, z, out = {}) {
  let sum = 0;
  for (const r of BIOMES) {
    const d = Math.hypot(x - r.cx, z - r.cz);
    const w = 1 - smoothstep(r.r * 0.62, r.r, d);
    out[r.id] = w; sum += w;
  }
  out.dunes = Math.max(0, 1 - sum);
  return out;
}
const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// atmosphere at a point, blended across the regions in range (fog, sky and light)
const _c = new THREE.Color();
export function atmosphereAt(x, z, out = {}) {
  const w = regionWeights(x, z);
  const sky = { zenith: new THREE.Color(0, 0, 0), horizon: new THREE.Color(0, 0, 0), haze: new THREE.Color(0, 0, 0), hazeSun: new THREE.Color(0, 0, 0) };
  const light = { sun: 0, hemi: 0, bounce: 0, sunCol: new THREE.Color(0, 0, 0), hemiSky: new THREE.Color(0, 0, 0), hemiGround: new THREE.Color(0, 0, 0) };
  const fog = { density: 0, scale: 0 };
  for (const r of REGIONS) {
    const k = w[r.id] || 0; if (k <= 0.0005) continue;
    fog.density += r.fog.density * k; fog.scale += r.fog.scale * k;
    sky.zenith.add(_c.set(r.sky.zenith).multiplyScalar(k));
    sky.horizon.add(_c.set(r.sky.horizon).multiplyScalar(k));
    sky.haze.add(_c.set(r.sky.haze).multiplyScalar(k));
    sky.hazeSun.add(_c.set(r.sky.hazeSun).multiplyScalar(k));
    light.sun += r.light.sun * k; light.hemi += r.light.hemi * k; light.bounce += r.light.bounce * k;
    light.sunCol.add(_c.set(r.light.sunCol).multiplyScalar(k));
    light.hemiSky.add(_c.set(r.light.hemiSky).multiplyScalar(k));
    light.hemiGround.add(_c.set(r.light.hemiGround).multiplyScalar(k));
  }
  out.w = w; out.sky = sky; out.fog = fog; out.light = light;
  return out;
}

// Which region is the camera inside? (for HUD labels and ambience)
export function regionAt(x, z) {
  const w = regionWeights(x, z);
  let best = REGIONS[0], bw = 0.5;
  for (const r of REGIONS) if ((w[r.id] || 0) > bw) { best = r; bw = w[r.id]; }
  return best;
}

const loaded = new Map();
// Region props are optional modules: a region still works (ground + sky) without one.
export async function buildProps(scene, terrain, ctx) {
  const groups = [];
  for (const r of BIOMES) {
    if (!r.props) continue;
    let mod = null;
    try { mod = await import(`./${r.props}.js`); } catch (e) { console.warn('region props missing', r.id, e.message); continue; }
    try {
      const g = mod.build(scene, terrain, { region: r, ...ctx });
      if (g) { loaded.set(r.id, g); groups.push(g); }
    } catch (e) { console.warn('region props failed', r.id, e); }
  }
  return {
    update(dt, t, wind, camPos) { for (const g of groups) g.update?.(dt, t, wind, camPos); },
    cull(camPos) { for (const g of groups) g.cull?.(camPos); },
    colliders: groups.flatMap((g) => g.colliders || []),
  };
}

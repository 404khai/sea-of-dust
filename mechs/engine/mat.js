import * as THREE from 'three';

// Material system for weathered hard-surface mechs, after mechanical-3d-craft's Dual-UV
// matte-satin standard (Law 3), adapted to a no-Blender, no-Cycles pipeline:
//
//   layer 0  albedo paint/steel canvas  (macro tint break-up, chipped paint, rust blooms, welds)
//   layer 1  per-vertex cavity + curvature attributes (the UV1 cavity-AO / bevel-wear channels,
//            computed from geometry in engine/grime.js instead of baked in Cycles)
//   layer 2  object-space contact grime (silt caked on lower limbs, dust on upward ledges, so it
//            never swims when the rig moves)
//   layer 3  decals/stencils on their own near-flat geometry (UV0 preserved, never tiled)
//
// Every surface class carries the calibration floors from the reference skill so nothing can drift
// back to plastic sheen: enamel roughness >= 0.62 / metalness <= 0.20 / no clearcoat, dark steel
// >= 0.50, brass 0.38-0.48 / metalness 0.80-0.92, chrome rods 0.14-0.24 / metalness >= 0.92,
// decals >= 0.72 / metalness <= 0.08, rubber >= 0.85 / metalness <= 0.06.

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const shade = (c, k) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return `rgb(${r},${g},${b})`;
};

function canvas(size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}
const S = 1024;

// ---------------------------------------------------------------- enamel / painted steel
export function paintMap(base, { seed = 7, chips = 1, rust = 0.5, grime = 0.7, macro = 0.06 } = {}) {
  const [cv, g] = canvas(S);
  const r = rng(seed);
  g.fillStyle = hex(base);
  g.fillRect(0, 0, S, S);
  // broad, low-contrast value drift: sun-bleached panels next to sheltered ones
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S, rad = 160 + r() * 420;
    const k = Math.max(0.9, Math.min(1.1, 1 + (r() - 0.5) * macro * 2));
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, shade(base, k));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.5;
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    g.globalAlpha = 1;
  }
  // fine mottling: per-pixel grain plus a few soft blisters, so no dot pattern can appear at any
  // texture repeat
  {
    const img = g.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * 10;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    g.putImageData(img, 0, 0);
  }
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 3 + r() * 16;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, r() > 0.5 ? 'rgba(248,238,216,0.05)' : 'rgba(48,34,20,0.06)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // brush drag marks
  for (let i = 0; i < 160; i++) {
    const x = r() * S, y = r() * S, w = 20 + r() * 140;
    g.strokeStyle = `rgba(255,248,232,${0.012 + r() * 0.03})`;
    g.lineWidth = 0.6 + r() * 2.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + (r() - 0.5) * 3); g.stroke();
  }
  // paint chips down to primer and bare metal, a few with a rust bleed under them
  const chipCount = Math.round(120 * chips);
  for (let i = 0; i < chipCount; i++) {
    const x = r() * S, y = r() * S, rad = 0.8 + r() * r() * 5;
    g.fillStyle = r() > 0.5 ? 'rgba(126,124,118,0.5)' : 'rgba(74,70,64,0.55)';
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, rr = rad * (0.5 + r() * 0.7);
      g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
    if (r() > 0.55) {
      g.strokeStyle = 'rgba(122,54,26,0.22)';
      g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(x, y + rad); g.lineTo(x + (r() - 0.5) * 20, y + rad + 6 + r() * 30); g.stroke();
    }
  }
  for (let i = 0; i < 55; i++) {
    const x = r() * S, y = r() * S, len = 16 + r() * 150, a = r() * Math.PI * 2;
    g.strokeStyle = `rgba(${186 + r() * 34},${184 + r() * 30},${176 + r() * 30},${0.06 + r() * 0.12})`;
    g.lineWidth = 0.5 + r() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let i = 0; i < 14 * rust; i++) {
    const x = r() * S, y = r() * S, rad = 5 + r() * 26;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${104 + r() * 34},${48 + r() * 18},${22},0.45)`);
    grd.addColorStop(0.55, 'rgba(92,44,20,0.16)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    g.globalAlpha = 0.26;
    g.fillStyle = 'rgba(78,40,22,1)';
    g.fillRect(x - 0.5, y, 1 + r(), 6 + r() * 40);
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 220 * grime; i++) {
    const x = r() * S, y = r() * S, rad = 1 + r() * 9;
    g.fillStyle = `rgba(46,36,26,${0.03 + r() * 0.05})`;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  // re-assert the base hue over everything: weathering must darken and desaturate, never bleach
  g.globalAlpha = 0.42;
  g.fillStyle = hex(base);
  g.fillRect(0, 0, S, S);
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Luminance-Sobel normal map from any albedo canvas: paint chips, grain and rust blooms then catch
// light as relief instead of reading as soft airbrushing (the reference skill's UV1 curvature channel,
// in its cheapest form).
export function heightToNormal(image, strength = 1.4, size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.drawImage(image, 0, 0, size, size);
  const src = g.getImageData(0, 0, size, size);
  const out = g.createImageData(size, size);
  const lum = (x, y) => {
    const i = ((y + size) % size * size + ((x + size) % size)) * 4;
    return (src.data[i] * 0.299 + src.data[i + 1] * 0.587 + src.data[i + 2] * 0.114) / 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      const i = (y * size + x) * 4;
      out.data[i] = Math.max(0, Math.min(255, (0.5 - dx * 0.5) * 255));
      out.data[i + 1] = Math.max(0, Math.min(255, (0.5 - dy * 0.5) * 255));
      out.data[i + 2] = 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function paintRough(base, { seed = 11, rough = 0.7 } = {}) {
  const [cv, g] = canvas(S);
  const r = rng(seed);
  g.fillStyle = `rgb(${rough * 255 | 0},${rough * 255 | 0},${rough * 255 | 0})`;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) {
    const x = r() * S, y = r() * S, rad = 4 + r() * 90;
    const v = Math.max(160, Math.min(255, (rough + (r() - 0.3) * 0.22) * 255)) | 0;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${v},${v},${v},0.55)`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // chips read glossier (bare metal) - dark = smooth
  for (let i = 0; i < 300; i++) {
    const x = r() * S, y = r() * S, rad = 0.6 + r() * 5;
    const cv2 = Math.max(150, 175 + r() * 40) | 0;
    g.fillStyle = `rgba(${cv2},${cv2},${cv2},0.45)`;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- steel plate / cast iron
export function steelMap(base, { seed = 3, welds = 0, rust = 0.5 } = {}) {
  const [cv, g] = canvas(S);
  const r = rng(seed);
  g.fillStyle = hex(base); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 200;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${r() > 0.5 ? 200 : 20},${r() > 0.5 ? 190 : 18},${r() > 0.5 ? 175 : 16},0.07)`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // hamme/turn marks
  for (let i = 0; i < 110; i++) {
    const x = r() * S, y = r() * S, w = 6 + r() * 60;
    g.strokeStyle = `rgba(255,250,240,${0.02 + r() * 0.05})`;
    g.lineWidth = 0.4 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.3, y + 4, x + w * 0.6, y - 4, x + w, y + (r() - 0.5) * 6); g.stroke();
  }
  for (let i = 0; i < 40 * rust; i++) {
    const x = r() * S, y = r() * S, rad = 8 + r() * 50;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(126,64,30,0.42)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  if (welds) {
    g.strokeStyle = 'rgba(150,148,142,0.35)';
    g.lineWidth = 3;
    for (let i = 0; i < welds; i++) {
      const y = r() * S;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x < S; x += 8) g.lineTo(x, y + Math.sin(x * 0.4) * 2.2);
      g.stroke();
    }
  }
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------- decals (UV0, never tiled)
export function decalTexture(draw, size = 512) {
  const [cv, g] = canvas(size);
  g.clearRect(0, 0, size, size);
  draw(g, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tracked(tex);
}

export function stencil(text, { ink = '#20180f', font = '700 120px ui-monospace, monospace', wear = 0.5, seed = 5, w = 512, h = 128 } = {}) {
  const [cv, g] = [document.createElement('canvas'), null];
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  // wear the paint off the stencil so it reads as sprayed years ago
  const r = rng(seed);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260 * wear; i++) {
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, 0.6 + r() * r() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tracked(tex);
}

export function hazardTexture({ a = '#c8a12c', b = '#241d14', seed = 9, w = 512, h = 128 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.fillStyle = b;
  const step = h * 1.1;
  for (let x = -h; x < w + h; x += step * 2) {
    g.beginPath(); g.moveTo(x, h); g.lineTo(x + step, h); g.lineTo(x + step + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill();
  }
  const r = rng(seed);
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(${180 + r() * 60},${170 + r() * 60},${150 + r() * 60},${0.05 + r() * 0.2})`;
    g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 3, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tracked(tex);
}

// ---------------------------------------------------------------- grime injection
// Shared shader patch. Reads aCav (cavity, curvature) vertex attributes plus world position and
// object-space normal: darkens crevices, dusts upward ledges and low surfaces, scrubs paint off
// convex edges toward bare metal, and raises roughness wherever grime lands.
export const GRIME = {
  dust: { value: new THREE.Color(0xa98f68) },
  dustAmount: { value: 0.5 },
  heightRange: { value: 1.5 },
  edgeWear: { value: 0.38 },
  wearColor: { value: new THREE.Color(0x9a938a) },
};

const PATCH = /* glsl */`
  float cavO = smoothstep(0.55, 1.0, vCav.x);
  float edgeO = smoothstep(0.35, 0.95, vCav.y);
  // cavity AO: crevices and seams go dark first
  diffuseColor.rgb *= mix(1.0, 0.5, cavO * 0.8);
  // convex edges lose their paint to bare metal, in patches
  float wearN = 0.55 + 0.45 * sin(vWPos.y * 23.1 + vWPos.x * 11.7) * sin(vWPos.z * 17.3);
  float wear = edgeO * smoothstep(0.15, 0.75, wearN) * uEdgeWear;
  diffuseColor.rgb = mix(diffuseColor.rgb, uWearColor * 1.15, wear);
  // upward ledges and low limbs collect dust/silt in object space (never swims)
  float up = smoothstep(0.25, 0.95, vObjN.y);
  float low = 1.0 - smoothstep(0.0, uHeightRange, vWPos.y + 0.15);
  float ledge = up * (0.35 + 0.65 * low);
  float dust = clamp((low * 0.8 + ledge * 0.55) * uDustAmount, 0.0, 0.7);
  dust *= 0.55 + 0.45 * sin(vWPos.x * 8.3 + vWPos.z * 5.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDust, clamp(dust + cavO * low * 0.35, 0.0, 0.95));
`;
const ROUGH_PATCH = /* glsl */`
  roughnessFactor = mix(roughnessFactor, 0.46, edgeO * uEdgeWear * 0.7);
  roughnessFactor = mix(roughnessFactor, 0.97, clamp(vDust, 0.0, 0.9) * 0.9);
`;

let UID = 0;
function patch(material, { wear = 1 } = {}) {
  const id = `mechgrime-${UID++}`;
  material.userData.grimeId = id;
  material.customProgramCacheKey = () => id + ':' + (material.metalness || 0).toFixed(2);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDust = GRIME.dust;
    shader.uniforms.uDustAmount = GRIME.dustAmount;
    shader.uniforms.uHeightRange = GRIME.heightRange;
    shader.uniforms.uEdgeWear = { value: GRIME.edgeWear.value * wear };
    shader.uniforms.uWearColor = GRIME.wearColor;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCav;\nvarying vec2 vCav;\nvarying vec3 vWPos;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCav = aCav;\nvObjN = normalize(normal);\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCav;\nvarying vec3 vWPos;\nvarying vec3 vObjN;\nuniform vec3 uDust; uniform float uDustAmount; uniform float uHeightRange; uniform float uEdgeWear; uniform vec3 uWearColor;')
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat vDust = 0.0;\n${PATCH}\nvDust = dust;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH_PATCH}`);
  };
  return material;
}

// ---------------------------------------------------------------- the surface classes
const cache = new Map();
const once = (key, fn) => (cache.has(key) ? cache.get(key) : (cache.set(key, fn()), cache.get(key)));

// Per-build texture ownership. Materials clone their maps so each plate can carry its own phase, and
// every clone is a separate GPU texture: without an owner the workshop leaks one texture set per
// rebuild. Cached source canvases are never disposed, only the clones a build created.
const ownedTextures = new Map();
let buildGen = 0;
export function beginBuild() { buildGen++; }
function tracked(tex) {
  if (buildGen > 0) {
    let arr = ownedTextures.get(buildGen);
    if (!arr) ownedTextures.set(buildGen, (arr = []));
    arr.push(tex);
  }
  return tex;
}
export function releaseOldTextures() {
  for (const [g, arr] of ownedTextures) {
    if (g >= buildGen) continue;
    for (const t of arr) t.dispose();
    ownedTextures.delete(g);
  }
}

export function enamel(color, { seed = 5, rough = 0.78, metal = 0.09, maps = 1, chips = 1, rust = 0.5, repeat = 1.15 } = {}) {
  const map = once(`e${color}${seed}${chips}${rust}`, () => paintMap(color, { seed, chips, rust }));
  const rmap = once(`er${color}${seed}`, () => paintRough(color, { seed: seed + 1, rough }));
  const nmap = once(`en${color}${seed}`, () => heightToNormal(map.image, 1.1));
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal, envMapIntensity: 0.45 });
  if (maps) {
    m.map = map; m.roughnessMap = rmap;
    m.map = map.clone(); m.map.needsUpdate = true;
    m.map.repeat.set(repeat, repeat); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
    m.roughnessMap = rmap.clone(); m.roughnessMap.needsUpdate = true;
    m.roughnessMap.repeat.set(repeat, repeat);
    m.normalMap = nmap.clone(); m.normalMap.needsUpdate = true;
    m.normalMap.repeat.set(repeat, repeat);
    m.normalScale = new THREE.Vector2(0.55, 0.55);
    tracked(m.map); tracked(m.roughnessMap); tracked(m.normalMap);
  } else m.color = new THREE.Color(color);
  m.envMapIntensity = 0.32;
  return patch(m, { wear: 1 });
}

export function steel(color = 0x3c4046, { seed = 3, rough = 0.58, metal = 0.6, repeat = 1 } = {}) {
  const map = once(`s${color}${seed}`, () => steelMap(color, { seed }));
  const nmap = once(`sn${color}${seed}`, () => heightToNormal(map.image, 0.9));
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, envMapIntensity: 0.5 });
  m.map = map.clone(); m.map.needsUpdate = true; m.map.repeat.set(repeat, repeat);
  m.normalMap = nmap.clone(); m.normalMap.needsUpdate = true; m.normalMap.repeat.set(repeat, repeat);
  m.normalScale = new THREE.Vector2(0.6, 0.6);
  tracked(m.map); tracked(m.normalMap);
  return patch(m, { wear: 0.7 });
}

export function brass(color = 0xb08b45) {
  const map = once(`b${color}`, () => steelMap(color, { seed: 21, rust: 0.2 }));
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.9, envMapIntensity: 0.75 });
  m.map = map.clone(); m.map.needsUpdate = true; m.map.repeat.set(3, 3);
  tracked(m.map);
  return patch(m, { wear: 0.4 });
}

export function chrome(color = 0xd8dadd) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.96, envMapIntensity: 1.05 });
  return patch(m, { wear: 0.15 });
}

export function rubber(color = 0x1a1a1c) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.2 });
  return patch(m, { wear: 0 });
}

export function matte(color, rough = 0.62) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.04, envMapIntensity: 0.3 });
  return patch(m, { wear: 0.5 });
}

export function canvasCloth(color = 0xd8c9a8) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.35 });
  return patch(m, { wear: 0.2 });
}

export function glass(color = 0x2a3a3f) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
}

export function glow(color = 0xffb04a, intensity = 1.0) {
  return new THREE.MeshStandardMaterial({ color: 0x0a0705, emissive: new THREE.Color(color), emissiveIntensity: intensity, roughness: 0.4, metalness: 0.2 });
}

export function decalMat(tex, { opacity = 0.95, rough = 0.72 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity, roughness: rough, metalness: 0.06, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, envMapIntensity: 0.25 });
  m.alphaTest = 0.02;
  m.userData.noGrime = true;
  return m;
}

// Every plate wants a different phase of the same paint job. Cloning the maps with an offset costs a
// texture handle and stops neighbouring panels from reading as a tiled wallpaper.
export function variant(mat, seed = 1, { repeat = null } = {}) {
  const m = mat.clone();
  const r = rng(seed * 977 + 13);
  for (const k of ['map', 'roughnessMap', 'normalMap']) {
    if (!mat[k]) continue;
    const t = tracked(mat[k].clone());
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const rep = repeat ?? mat[k].repeat.x;
    t.repeat.set(rep, rep);
    t.offset.set(r(), r());
    m[k] = t;
  }
  return m;
}

export const palette = {
  ochre: 0xb1804a,
  ochreLight: 0xc9a06a,
  oxide: 0x8a3f2a,
  slate: 0x4c545c,
  slateDark: 0x333a40,
  bone: 0xd6c6a2,
  steel: 0x3d4248,
  brass: 0xb08b45,
  rust: 0x7a3c22,
};

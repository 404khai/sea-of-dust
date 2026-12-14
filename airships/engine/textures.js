import * as THREE from 'three';

// Procedural, offline texture painters. Everything is drawn into canvases at load time so the
// build ships zero image assets and never touches the network.

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function tex(c, { repeat = [1, 1], srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}

export const css = (c) => '#' + new THREE.Color(c).getHexString();

export function woodPlanks({ base = 0x7a4a2a, seed = 3, planks = 8, w = 512, h = 512, grain = 0.22, repeat = [1, 1], tar = 0 } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(base);
  const ph = h / planks;
  for (let p = 0; p < planks; p++) {
    const k = 0.82 + r() * 0.3;
    g.fillStyle = css(col.clone().multiplyScalar(k));
    g.fillRect(0, p * ph, w, ph);
    for (let l = 0; l < 26; l++) {
      g.strokeStyle = `rgba(${r() < 0.5 ? '30,16,8' : '255,230,190'},${grain * r() * 0.5})`;
      g.lineWidth = 0.5 + r() * 1.4;
      g.beginPath();
      const y0 = p * ph + r() * ph;
      g.moveTo(0, y0);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.02 + l) * 1.5 + (r() - 0.5) * 1.2);
      g.stroke();
    }
    const off = r() * w;
    for (let x = off % 170; x < w; x += 150 + r() * 60) { g.fillStyle = 'rgba(20,10,5,0.55)'; g.fillRect(x, p * ph, 2, ph); }
    g.fillStyle = 'rgba(15,8,4,0.7)';
    g.fillRect(0, p * ph, w, 1.5);
  }
  if (tar > 0) { g.fillStyle = `rgba(12,8,6,${tar})`; g.fillRect(0, 0, w, h); }
  return tex(c, { repeat });
}

export function metalPlates({ base = 0x5a5550, seed = 5, w = 512, h = 512, cells = [4, 3], rivet = 0xb8a890, rust = 0.25, repeat = [1, 1] } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(base);
  const cw = w / cells[0], ch = h / cells[1];
  for (let y = 0; y < cells[1]; y++) for (let x = 0; x < cells[0]; x++) {
    g.fillStyle = css(col.clone().multiplyScalar(0.85 + r() * 0.3));
    g.fillRect(x * cw, y * ch, cw, ch);
    const gr = g.createRadialGradient(x * cw + cw * r(), y * ch + ch * r(), 4, x * cw + cw / 2, y * ch + ch / 2, cw);
    gr.addColorStop(0, `rgba(140,70,30,${rust * r()})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x * cw, y * ch, cw, ch);
    g.strokeStyle = 'rgba(10,8,6,0.8)'; g.lineWidth = 2; g.strokeRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
    g.fillStyle = css(rivet);
    for (let k = 8; k < cw; k += 22) { g.beginPath(); g.arc(x * cw + k, y * ch + 7, 2.4, 0, 7); g.arc(x * cw + k, y * ch + ch - 7, 2.4, 0, 7); g.fill(); }
  }
  return tex(c, { repeat });
}

// Sail cloth: weave, panel seams, stains, optional stripes/patches/stencil, and an alpha mask that
// must be the SAME function passed to the Membrane so holes are both invisible and aero-free.
export function sailCloth({ color = 0xe8dcc0, seed = 7, w = 512, h = 512, seams = 6, seamAxis = 'v', stains = 0.35, patches = [], stencil = null, mask = null, edge = 0x3a2a1c, stripes = null } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(color);
  g.fillStyle = css(col); g.fillRect(0, 0, w, h);
  if (stripes) for (const s of stripes) { g.fillStyle = css(s.color); g.fillRect(0, (1 - s.v1) * h, w, (s.v1 - s.v0) * h); }
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.03})`; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(255,255,255,${r() * 0.03})`; g.fillRect(x, 0, 1, h); }
  g.strokeStyle = 'rgba(40,25,15,0.35)'; g.lineWidth = 2;
  for (let s = 1; s < seams; s++) {
    g.beginPath();
    if (seamAxis === 'v') { g.moveTo(0, (s * h) / seams); g.lineTo(w, (s * h) / seams); } else { g.moveTo((s * w) / seams, 0); g.lineTo((s * w) / seams, h); }
    g.stroke();
  }
  for (const p of patches) {
    g.fillStyle = css(p.color);
    g.fillRect(p.u * w, (1 - p.v - p.h) * h, p.w * w, p.h * h);
    g.strokeStyle = 'rgba(30,20,10,0.6)'; g.setLineDash([4, 3]); g.strokeRect(p.u * w, (1 - p.v - p.h) * h, p.w * w, p.h * h); g.setLineDash([]);
  }
  if (stencil) { g.save(); stencil(g, w, h); g.restore(); }
  for (let s = 0; s < 14 * stains; s++) {
    const x = r() * w, y = h * (0.5 + r() * 0.5), rad = 20 + r() * 90;
    const gr = g.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, `rgba(90,60,30,${0.18 * stains})`); gr.addColorStop(1, 'rgba(90,60,30,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const dg = g.createLinearGradient(0, h, 0, h * 0.55);
  dg.addColorStop(0, 'rgba(160,120,70,0.22)'); dg.addColorStop(1, 'rgba(160,120,70,0)');
  g.fillStyle = dg; g.fillRect(0, 0, w, h);
  g.strokeStyle = css(edge); g.lineWidth = 6; g.globalAlpha = 0.6; g.strokeRect(0, 0, w, h); g.globalAlpha = 1;
  if (mask) {
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const m = mask(x / (w - 1), 1 - y / (h - 1));
      const o = (y * w + x) * 4;
      if (m < 0.5) d[o + 3] = 0;
      else if (m < 0.6) { d[o] *= 0.55; d[o + 1] *= 0.5; d[o + 2] *= 0.45; }
    }
    g.putImageData(img, 0, 0);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function sandTexture({ seed = 11, w = 512, h = 512 } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  g.fillStyle = '#c99a62'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,225,170' : '120,80,40'},${r() * 0.12})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  for (let y = 0; y < h; y += 7) {
    g.strokeStyle = 'rgba(110,70,35,0.14)'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + y * 0.3) * 2.5);
    g.stroke();
  }
  return tex(c, { repeat: [60, 60] });
}

export function skyTexture({ top = 0x6f93b8, mid = 0xd9c4a0, bottom = 0xe8b787 } = {}) {
  const [c, g] = canvas(4, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, css(top)); gr.addColorStop(0.55, css(mid)); gr.addColorStop(1, css(bottom));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ragged-edge helpers for masks. All take (u, v) in [0,1] and return presence 0/1.
export function hashNoise(x, seed = 0) {
  const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function smoothNoise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
  return hashNoise(i, seed) * (1 - t) + hashNoise(i + 1, seed) * t;
}

// ---- PBR detail maps. Every painter can return { map, normalMap, roughnessMap } built from the
// same layout so grooves, rivets and weave line up with the colour.
export function heightToNormal(hc, strength = 2, { repeat = [1, 1] } = {}) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const o = (y * w + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, { repeat, srgb: false });
}

function grey(c, srgb = false, repeat = [1, 1]) { return tex(c, { repeat, srgb }); }

export function woodSet({ base = 0x7a4a2a, seed = 3, planks = 8, w = 512, h = 512, grain = 0.22, repeat = [1, 1], tar = 0, rough = 0.78 } = {}) {
  const map = woodPlanks({ base, seed, planks, w, h, grain, repeat, tar });
  const r = rng(seed + 100);
  const [hc, hg] = canvas(w, h), [rc, rg] = canvas(w, h);
  const ph = h / planks;
  hg.fillStyle = '#9a9a9a'; hg.fillRect(0, 0, w, h);
  const rv = Math.round(rough * 255);
  rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(0, 0, w, h);
  for (let p = 0; p < planks; p++) {
    const dip = (r() - 0.5) * 30;
    hg.fillStyle = `rgb(${150 + dip},${150 + dip},${150 + dip})`; hg.fillRect(0, p * ph + 2, w, ph - 3);
    for (let l = 0; l < 40; l++) {
      const y0 = p * ph + r() * ph, v = r() < 0.5 ? 120 : 175;
      hg.strokeStyle = `rgba(${v},${v},${v},0.5)`; hg.lineWidth = 0.6 + r() * 1.2; hg.beginPath(); hg.moveTo(0, y0);
      for (let x = 0; x <= w; x += 24) hg.lineTo(x, y0 + Math.sin(x * 0.02 + l) * 1.5);
      hg.stroke();
      const rr = Math.max(0, Math.min(255, rv + (r() - 0.5) * 60));
      rg.strokeStyle = `rgba(${rr},${rr},${rr},0.35)`; rg.lineWidth = 2 + r() * 4; rg.beginPath(); rg.moveTo(0, y0); rg.lineTo(w, y0 + (r() - 0.5) * 6); rg.stroke();
    }
    hg.fillStyle = '#1e1e1e'; hg.fillRect(0, p * ph, w, 2.5);
    rg.fillStyle = '#f0f0f0'; rg.fillRect(0, p * ph, w, 2.5);
    const off = r() * w;
    for (let x = off % 170; x < w; x += 150 + r() * 60) { hg.fillStyle = '#2a2a2a'; hg.fillRect(x, p * ph, 2.5, ph); hg.fillStyle = '#d0d0d0'; hg.beginPath(); hg.arc(x + 7, p * ph + ph * 0.3, 2, 0, 7); hg.arc(x + 7, p * ph + ph * 0.7, 2, 0, 7); hg.fill(); }
  }
  return { map, normalMap: heightToNormal(hc, 3.2, { repeat }), roughnessMap: grey(rc, false, repeat) };
}

export function metalSet({ base = 0x5a5550, seed = 5, w = 512, h = 512, cells = [4, 3], rivet = 0xb8a890, rust = 0.25, repeat = [1, 1], plates = true, rough = 0.55 } = {}) {
  const r = rng(seed + 200);
  let map = null;
  const [hc, hg] = canvas(w, h), [rc, rg] = canvas(w, h);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, w, h);
  const rv = Math.round(rough * 255);
  rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { const v = 100 + r() * 60; hg.fillStyle = `rgba(${v},${v},${v},0.25)`; hg.beginPath(); hg.arc(r() * w, r() * h, 3 + r() * 10, 0, 7); hg.fill(); }
  for (let i = 0; i < 300; i++) { const v = Math.min(255, rv + r() * 90); rg.fillStyle = `rgba(${v},${v},${v},0.3)`; rg.beginPath(); rg.arc(r() * w, r() * h, 6 + r() * 26, 0, 7); rg.fill(); }
  if (plates) {
    map = metalPlates({ base, seed, w, h, cells, rivet, rust, repeat });
    const cw = w / cells[0], ch = h / cells[1];
    for (let y = 0; y < cells[1]; y++) for (let x = 0; x < cells[0]; x++) {
      hg.fillStyle = '#202020'; hg.fillRect(x * cw, y * ch, cw, 3); hg.fillRect(x * cw, y * ch, 3, ch);
      hg.fillStyle = '#f2f2f2';
      for (let k = 8; k < cw; k += 22) { hg.beginPath(); hg.arc(x * cw + k, y * ch + 7, 3, 0, 7); hg.arc(x * cw + k, y * ch + ch - 7, 3, 0, 7); hg.fill(); }
    }
  }
  return { map, normalMap: heightToNormal(hc, 2.4, { repeat }), roughnessMap: grey(rc, false, repeat) };
}

let _weave = null;
export function weaveNormal() {
  if (_weave) return _weave;
  const [hc, hg] = canvas(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const v = 128 + 60 * Math.sin(x * 1.6) * Math.sin(y * 0.4) + 60 * Math.sin(y * 1.6) * Math.sin(x * 0.4 + 1.57);
    hg.fillStyle = `rgb(${v},${v},${v})`; hg.fillRect(x, y, 1, 1);
  }
  _weave = heightToNormal(hc, 1.2, { repeat: [10, 10] });
  return _weave;
}

let _grit = null;
export function gritSet() {
  if (_grit) return _grit;
  const r = rng(77);
  const [hc, hg] = canvas(256, 256), [rc, rg] = canvas(256, 256);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, 256, 256); rg.fillStyle = '#c8c8c8'; rg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) { const v = 90 + r() * 80; hg.fillStyle = `rgba(${v},${v},${v},0.5)`; hg.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 200; i++) { const v = 150 + r() * 100; rg.fillStyle = `rgba(${v},${v},${v},0.25)`; rg.beginPath(); rg.arc(r() * 256, r() * 256, 4 + r() * 18, 0, 7); rg.fill(); }
  _grit = { normalMap: heightToNormal(hc, 1.5, { repeat: [4, 4] }), roughnessMap: grey(rc, false, [4, 4]) };
  return _grit;
}

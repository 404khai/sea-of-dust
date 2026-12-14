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

export function woodPlanks({ base = 0x7a4a2a, seed = 3, planks = 8, w = 1024, h = 1024, grain = 0.22, repeat = [1, 1], tar = 0 } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(base);
  const ph = h / planks;
  for (let p = 0; p < planks; p++) {
    const k = 0.78 + r() * 0.38;
    const tone = col.clone().multiplyScalar(k);
    g.fillStyle = css(tone); g.fillRect(0, p * ph, w, ph);
    // grain: arcs that follow the plank length, denser toward the edges (flat-sawn figure)
    for (let l = 0; l < 64; l++) {
      const y0 = p * ph + (r() < 0.5 ? r() * ph * 0.25 : ph * (0.75 + r() * 0.25));
      const dark = r() < 0.62;
      g.strokeStyle = dark ? `rgba(24,12,6,${grain * (0.25 + r() * 0.9)})` : `rgba(255,232,196,${grain * r() * 0.35})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); g.moveTo(0, y0);
      const wob = 1 + r() * 2.4;
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.012 * wob + l) * (0.8 + l * 0.04) + (r() - 0.5) * 0.8);
      g.stroke();
    }
    // knots with concentric rings and a darker halo
    const knots = Math.floor(r() * 2.4);
    for (let kn = 0; kn < knots; kn++) {
      const kx = r() * w, ky = p * ph + ph * (0.3 + r() * 0.4), kr = ph * (0.05 + r() * 0.09);
      const gr = g.createRadialGradient(kx, ky, kr * 0.2, kx, ky, kr * 3.2);
      gr.addColorStop(0, 'rgba(28,14,6,0.9)'); gr.addColorStop(0.35, 'rgba(60,32,14,0.55)'); gr.addColorStop(1, 'rgba(60,32,14,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(kx, ky, kr * 3.2, kr * 3.2, 0, 0, 7); g.fill();
      for (let q = 1; q <= 4; q++) { g.strokeStyle = `rgba(30,16,8,${0.5 - q * 0.09})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx, ky, kr * q * 0.55, kr * q * 0.34, 0.2, 0, 7); g.stroke(); }
    }
    // butt joints, with a tarred dark seam and treenails either side
    const off = r() * w;
    for (let x = off % 190; x < w; x += 170 + r() * 70) {
      g.fillStyle = 'rgba(16,8,4,0.8)'; g.fillRect(x, p * ph + 1, 3.5, ph - 2);
      g.fillStyle = 'rgba(255,225,185,0.12)'; g.fillRect(x + 3.5, p * ph + 1, 1.5, ph - 2);
      for (const yy of [0.28, 0.72]) { g.fillStyle = 'rgba(18,10,5,0.75)'; g.beginPath(); g.arc(x + (r() < 0.5 ? -12 : 14), p * ph + ph * yy, 3.4, 0, 7); g.fill(); g.fillStyle = 'rgba(220,190,150,0.12)'; g.beginPath(); g.arc(x - 13, p * ph + ph * yy, 1.4, 0, 7); g.fill(); }
    }
    // plank seam: a tar line with a bleached lip on the sunlit side (reads as a lap in the albedo)
    g.fillStyle = 'rgba(12,7,4,0.92)'; g.fillRect(0, p * ph, w, 3);
    g.fillStyle = 'rgba(255,236,200,0.16)'; g.fillRect(0, p * ph + 3, w, 2.5);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, p * ph + ph - 2, w, 2);
    // sun bleaching across the plank, strongest at the top of each plank
    const bg = g.createLinearGradient(0, p * ph, 0, p * ph + ph);
    bg.addColorStop(0, 'rgba(255,240,214,0.14)'); bg.addColorStop(0.45, 'rgba(255,240,214,0.02)'); bg.addColorStop(1, 'rgba(20,10,5,0.14)');
    g.fillStyle = bg; g.fillRect(0, p * ph, w, ph);
  }
  if (tar > 0) {
    g.fillStyle = `rgba(12,8,6,${tar})`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(0,0,0,${tar * r() * 0.5})`; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 40, 0, 7); g.fill(); }
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,235,200' : '40,22,10'},${r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  return tex(c, { repeat });
}

export function metalPlates({ base = 0x5a5550, seed = 5, w = 1024, h = 1024, cells = [4, 3], rivet = 0xb8a890, rust = 0.25, repeat = [1, 1] } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(base);
  const cw = w / cells[0], ch = h / cells[1];
  for (let y = 0; y < cells[1]; y++) for (let x = 0; x < cells[0]; x++) {
    // each plate its own tone, so the surface never reads as one flat sheet
    g.fillStyle = css(col.clone().multiplyScalar(0.82 + r() * 0.34));
    g.fillRect(x * cw, y * ch, cw, ch);
    // rolled-steel mottling and hammer marks
    for (let i = 0; i < 60; i++) {
      const px = x * cw + r() * cw, py = y * ch + r() * ch, rad = 4 + r() * 30;
      const gr = g.createRadialGradient(px, py, 1, px, py, rad);
      gr.addColorStop(0, r() < 0.5 ? `rgba(255,255,255,${0.05 * r()})` : `rgba(0,0,0,${0.09 * r()})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    // rust blooms from the edges and around rivets
    for (let i = 0; i < 7; i++) {
      const px = x * cw + (r() < 0.5 ? r() * cw * 0.2 : cw * (0.8 + r() * 0.2)), py = y * ch + r() * ch, rad = cw * (0.08 + r() * 0.3);
      const gr = g.createRadialGradient(px, py, 2, px, py, rad);
      gr.addColorStop(0, `rgba(140,66,26,${rust * (0.5 + r() * 0.5)})`); gr.addColorStop(0.6, `rgba(110,52,20,${rust * 0.25})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    // scratches: fine bright lines with a dark twin, mostly along one direction
    for (let i = 0; i < 26; i++) {
      const px = x * cw + r() * cw, py = y * ch + r() * ch, L = 10 + r() * 70, a = (r() - 0.5) * 0.9;
      g.strokeStyle = `rgba(255,250,240,${0.05 + r() * 0.1})`; g.lineWidth = 0.6 + r() * 0.9;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.moveTo(px, py + 1.2); g.lineTo(px + Math.cos(a) * L, py + 1.2 + Math.sin(a) * L); g.stroke();
    }
    // plate seam: dark gap, bright worn lip on the outer edge (edge wear)
    g.fillStyle = 'rgba(6,5,4,0.92)'; g.fillRect(x * cw, y * ch, cw, 4); g.fillRect(x * cw, y * ch, 4, ch);
    g.fillStyle = 'rgba(255,246,232,0.22)'; g.fillRect(x * cw + 4, y * ch + 4, cw - 4, 2.5); g.fillRect(x * cw + 4, y * ch + 4, 2.5, ch - 4);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x * cw, y * ch + ch - 3, cw, 3); g.fillRect(x * cw + cw - 3, y * ch, 3, ch);
    // rivet line along the top and bottom edges, each with a shadow and a highlight
    g.fillStyle = css(rivet);
    for (let k = 10; k < cw - 6; k += 26) for (const yy of [10, ch - 10]) {
      g.beginPath(); g.arc(x * cw + k, y * ch + yy, 3.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x * cw + k + 1.4, y * ch + yy + 1.6, 2.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,240,0.35)'; g.beginPath(); g.arc(x * cw + k - 1.1, y * ch + yy - 1.1, 1.4, 0, 7); g.fill();
      g.fillStyle = css(rivet);
    }
  }
  return tex(c, { repeat });
}

// Sail cloth: per-panel tone, weave, double-stitched seams, sewn hems on every edge that survives
// the mask, corner reinforcement patches, reef points, sun-fade toward the head, mottling, drip
// streaks under battens/seams, stains, patches, stencil, frayed darkened tears, and an alpha mask
// that must be the SAME function passed to the Membrane so holes are both invisible and aero-free.
// A sewn-on cloth patch rather than a flat decal: a slightly skewed, rotated quad of its own
// weathered cloth (tinted toward the sail by `blend`), with weave, mottle and grime toward its
// hem, a raised-layer shadow, a double row of stitches inset from the edge and tacked corners.
function sailPatch(g, p, w, h, r, sail, stitchCol) {
  const pc = new THREE.Color(p.color).lerp(sail, p.blend ?? 0.3);
  const pw = p.w * w, ph = p.h * h, m = Math.min(pw, ph);
  g.save(); g.translate(p.u * w + pw / 2, (1 - p.v - p.h) * h + ph / 2); g.rotate(p.rot ?? (r() - 0.5) * 0.16);
  const j = () => (r() - 0.5) * m * 0.1;
  const pts = [[-pw / 2 + j(), -ph / 2 + j()], [pw / 2 + j(), -ph / 2 + j()], [pw / 2 + j(), ph / 2 + j()], [-pw / 2 + j(), ph / 2 + j()]];
  const path = (ins = 0) => { g.beginPath(); pts.forEach(([a, b], i) => { const x = a * (1 - (2 * ins) / pw), y = b * (1 - (2 * ins) / ph); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
  g.save(); g.translate(1.5, 2.5); path(); g.fillStyle = 'rgba(12,6,2,0.4)'; g.fill(); g.restore();
  path(); g.fillStyle = css(pc); g.fill();
  g.save(); path(); g.clip();
  for (let y = -ph / 2; y < ph / 2; y += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`; g.fillRect(-pw / 2, y, pw, 1); }
  for (let x = -pw / 2; x < pw / 2; x += 3) { g.fillStyle = `rgba(255,250,235,${r() * 0.05})`; g.fillRect(x, -ph / 2, 1, ph); }
  for (let i = 0; i < 8; i++) {
    const x = (r() - 0.5) * pw, y = (r() - 0.5) * ph, rad = m * (0.2 + r() * 0.5), dark = r() < 0.65;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, dark ? 'rgba(40,22,8,0.28)' : 'rgba(255,240,210,0.14)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.lineWidth = m * 0.22; g.strokeStyle = 'rgba(30,14,4,0.22)'; path(); g.stroke();
  g.restore();
  g.lineWidth = 1.1; g.strokeStyle = stitchCol; g.setLineDash([3, 2]);
  for (const ins of [Math.max(2.5, m * 0.06), Math.max(5, m * 0.12)]) { path(ins); g.stroke(); }
  g.setLineDash([]); g.lineWidth = 1.4;
  for (const [a, b] of pts) { const x = a * 0.86, y = b * 0.86; g.beginPath(); g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3); g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3); g.stroke(); }
  g.restore();
}

export function sailCloth({ color = 0xe8dcc0, seed = 7, w = 512, h = 512, seams = 6, seamAxis = 'v', stains = 0.35, patches = [], stencil = null, mask = null, edge = 0x3a2a1c, stripes = null, hem = 0.028, corners = true, reef = 0, fade = 0.12, mottle = 0.08, streaks = 0.5, wear = 2, stitch = null } = {}) {
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  const col = new THREE.Color(color);
  const lum = col.r * 0.3 + col.g * 0.55 + col.b * 0.15;
  const ink = lum > 0.35 ? '40,25,15' : '8,8,8';
  const stitchCol = stitch ?? (lum > 0.35 ? 'rgba(60,40,25,0.55)' : 'rgba(10,10,10,0.45)');
  g.fillStyle = css(col); g.fillRect(0, 0, w, h);
  const nP = Math.max(1, seams);
  for (let p = 0; p < nP; p++) {
    const k = 1 + (r() - 0.5) * 0.12;
    g.fillStyle = css(col.clone().multiplyScalar(k));
    if (seamAxis === 'v') g.fillRect(0, (p * h) / nP, w, h / nP + 1); else g.fillRect((p * w) / nP, 0, w / nP + 1, h);
  }
  if (stripes) for (const s of stripes) { g.fillStyle = css(s.color); g.fillRect(0, (1 - s.v1) * h, w, (s.v1 - s.v0) * h); }
  for (let i = 0; i < 26 * mottle * 10; i++) {
    const x = r() * w, y = r() * h, rad = 30 + r() * 110, lighter = r() < 0.5;
    const gr = g.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, lighter ? `rgba(255,245,225,${mottle * (lum > 0.35 ? 0.9 : 0.35)})` : `rgba(20,12,6,${mottle})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  if (fade > 0) { const fg = g.createLinearGradient(0, 0, 0, h * 0.7); fg.addColorStop(0, `rgba(255,240,215,${fade})`); fg.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = fg; g.fillRect(0, 0, w, h); }
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.03})`; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(255,255,255,${r() * 0.03})`; g.fillRect(x, 0, 1, h); }
  // drip streaks running down from seams/battens and the head
  const lines = [0]; for (let s = 1; s < seams; s++) if (seamAxis === 'v') lines.push((s * h) / seams);
  for (let i = 0; i < 40 * streaks; i++) {
    const x = r() * w, y0 = lines[Math.floor(r() * lines.length)] + 3, len = 20 + r() * 90;
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, `rgba(${ink},${0.1 + r() * 0.12})`); gr.addColorStop(1, `rgba(${ink},0)`);
    g.fillStyle = gr; g.fillRect(x, y0, 1.5 + r() * 3, len);
  }
  // double-stitched seams with a shadowed overlap
  for (let s = 1; s < seams; s++) {
    const t = (s * (seamAxis === 'v' ? h : w)) / seams;
    g.fillStyle = `rgba(${ink},0.18)`;
    if (seamAxis === 'v') g.fillRect(0, t - 3, w, 6); else g.fillRect(t - 3, 0, 6, h);
    g.strokeStyle = stitchCol; g.lineWidth = 1; g.setLineDash([3, 2]);
    for (const o of [-2.5, 2.5]) { g.beginPath(); if (seamAxis === 'v') { g.moveTo(0, t + o); g.lineTo(w, t + o); } else { g.moveTo(t + o, 0); g.lineTo(t + o, h); } g.stroke(); }
    g.setLineDash([]);
  }
  if (reef > 0) for (let k = 1; k <= reef; k++) {
    const y = h * (1 - 0.12 * k);
    g.fillStyle = `rgba(${ink},0.25)`; g.fillRect(0, y - 1, w, 2);
    for (let x = 10; x < w; x += 22) { g.fillStyle = 'rgba(40,28,18,0.7)'; g.fillRect(x, y - 5, 2, 10); }
  }
  for (const p of patches) sailPatch(g, p, w, h, r, col, stitchCol);
  for (let i = 0; i < wear; i++) {
    const pw = 0.05 + r() * 0.08, ph = 0.04 + r() * 0.07, u = 0.1 + r() * 0.75, v = 0.1 + r() * 0.75;
    g.fillStyle = css(col.clone().multiplyScalar(0.8 + r() * 0.35).offsetHSL((r() - 0.5) * 0.03, 0, 0));
    g.save(); g.translate(u * w, (1 - v) * h); g.rotate((r() - 0.5) * 0.3);
    g.fillRect(0, 0, pw * w, ph * h);
    g.strokeStyle = stitchCol; g.setLineDash([3, 2]); g.strokeRect(2, 2, pw * w - 4, ph * h - 4); g.setLineDash([]);
    g.restore();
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
  // hems: a folded double band on each edge, stitched, plus triangular corner reinforcements
  const hp = Math.max(4, hem * w);
  g.fillStyle = css(new THREE.Color(edge).lerp(col, 0.45)); g.globalAlpha = 0.85;
  g.fillRect(0, 0, w, hp); g.fillRect(0, h - hp, w, hp); g.fillRect(0, 0, hp, h); g.fillRect(w - hp, 0, hp, h);
  g.globalAlpha = 1; g.strokeStyle = stitchCol; g.lineWidth = 1; g.setLineDash([3, 2]); g.strokeRect(hp - 3, hp - 3, w - 2 * hp + 6, h - 2 * hp + 6); g.setLineDash([]);
  if (corners) {
    const cs = w * 0.11;
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
      g.fillStyle = css(col.clone().multiplyScalar(0.86)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + sx * cs, y); g.lineTo(x, y + sy * cs); g.closePath(); g.fill();
      g.strokeStyle = stitchCol; g.setLineDash([3, 2]);
      for (const f of [0.55, 0.8, 1]) { g.beginPath(); g.moveTo(x + sx * cs * f, y); g.lineTo(x, y + sy * cs * f); g.stroke(); }
      g.setLineDash([]);
      g.fillStyle = 'rgba(70,60,45,0.9)'; g.beginPath(); g.arc(x + sx * cs * 0.22, y + sy * cs * 0.22, 3.5, 0, 7); g.fill();
    }
  }
  g.strokeStyle = css(edge); g.lineWidth = 3; g.globalAlpha = 0.7; g.strokeRect(0, 0, w, h); g.globalAlpha = 1;
  if (mask) {
    // tears: transparent beyond the mask, a charred/frayed darkened band just inside it
    const img = g.getImageData(0, 0, w, h);
    const d = img.data, inside = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) inside[y * w + x] = mask(x / (w - 1), 1 - y / (h - 1)) >= 0.5 ? 1 : 0;
    const R = 6, dist = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) dist[i] = inside[i] ? 255 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!dist[i]) continue; let v = dist[i]; if (x) v = Math.min(v, dist[i - 1] + 1); if (y) v = Math.min(v, dist[i - w] + 1); dist[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!dist[i]) continue; let v = dist[i]; if (x < w - 1) v = Math.min(v, dist[i + 1] + 1); if (y < h - 1) v = Math.min(v, dist[i + w] + 1); dist[i] = v; }
    // loose threads: short strokes crossing the tear edge, so a rip reads as frayed weave rather
    // than a punched hole (drawn after the mask, only just outside it)
    const [, tg] = canvas(w, h);
    tg.globalAlpha = 0.9;
    for (let n = 0; n < 900; n++) {
      const x = Math.floor(r() * w), y = Math.floor(r() * h), o = (y * w + x) * 4;
      if (inside[y * w + x]) continue;
      let near = false;
      for (let k2 = 1; k2 <= 4 && !near; k2++) for (let a2 = 0; a2 < 8; a2++) {
        const xx = x + Math.round(Math.cos(a2) * k2), yy = y + Math.round(Math.sin(a2) * k2);
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && inside[yy * w + xx]) near = true;
      }
      if (!near) continue;
      const ang = r() * Math.PI * 2, len = 2 + r() * 7;
      tg.strokeStyle = `rgba(${ink === '8,8,8' ? '200,195,185' : '40,30,20'},${0.35 + r() * 0.5})`;
      tg.lineWidth = 0.8 + r() * 0.7;
      tg.beginPath(); tg.moveTo(x, y); tg.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); tg.stroke();
    }
    // outside the mask only the thread strokes survive; everything else is cut by alphaTest
    const td = tg.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, o = i * 4;
      if (!inside[i]) { d[o] = td[o]; d[o + 1] = td[o + 1]; d[o + 2] = td[o + 2]; d[o + 3] = td[o + 3]; continue; }
      const near = dist[i];
      if (near > 0 && near <= R) { const k = 0.4 + 0.6 * (near / R); const n = 0.8 + 0.4 * hashNoise(x * 0.37 + y * 0.11, seed); d[o] *= k * n; d[o + 1] *= k * n * 0.95; d[o + 2] *= k * n * 0.9; }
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
  for (let i = 0; i < 9000; i++) { const v = 120 + r() * 40; hg.fillStyle = `rgba(${v},${v},${v},0.22)`; hg.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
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
  for (let i = 0; i < 7000; i++) { const v = 110 + r() * 50; hg.fillStyle = `rgba(${v},${v},${v},0.2)`; hg.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  return { map, normalMap: heightToNormal(hc, 3.0, { repeat }), roughnessMap: grey(rc, false, repeat) };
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

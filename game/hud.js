import { COURSE } from './world/course.js';
import { HALF } from './world/course.js';

// DOM HUD: race status, compass tape, speed/altitude, boost stacks, prompts, minimap and controls card.
const el = (tag, cls, parent, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
export const fmtTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };

export class HUD {
  constructor(root) {
    this.root = el('div', 'hud hidden', root);
    const tl = el('div', 'hud-tl', this.root);
    this.pos = el('div', 'hud-pos', tl);
    this.lap = el('div', 'hud-lap', tl);
    this.region = el('div', 'hud-region', tl);
    this.time = el('div', 'hud-time', tl);
    this.board = el('div', 'hud-board', tl);
    const cmp = el('div', 'hud-compass', this.root);
    this.tape = el('div', 'tape', cmp);
    const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let k = -1; k <= 2; k++) for (let d = 0; d < 360; d += 15) {
      const t = el('span', d % 45 === 0 ? 'tick major' : 'tick', this.tape, d % 45 === 0 ? labels[d / 45] : '');
      t.style.left = `${(k * 360 + d) * 4}px`;
    }
    this.gateMark = el('div', 'gate-mark', cmp, '▼');
    el('div', 'needle', cmp);
    const bl = el('div', 'hud-bl', this.root);
    this.mode = el('div', 'hud-mode', bl);
    this.speed = el('div', 'hud-speed', bl);
    this.alt = el('div', 'hud-alt', bl);
    const bst = el('div', 'hud-boost', bl);
    el('div', 'lbl', bst, 'WIND STACKS');
    this.pips = el('div', 'pips', bst);
    this.pipEls = Array.from({ length: 8 }, () => el('span', 'pip', this.pips));
    this.decay = el('div', 'decay', bst); this.decayFill = el('div', 'fill', this.decay);
    this.stallBar = el('div', 'hud-aoa', bl);
    const dr = el('div', 'hud-draught', bl);
    this.draughtLbl = el('div', 'lbl', dr, 'TORNADO');
    this.draughtBar = el('div', 'bar', dr);
    this.draughtFill = el('div', 'fill', this.draughtBar);
    this.draught = dr;
    this.prompt = el('div', 'hud-prompt', this.root);
    this.warn = el('div', 'hud-warn', this.root);
    this.big = el('div', 'hud-big', this.root);
    this.toast = el('div', 'hud-toast', this.root);
    const mm = el('div', 'hud-map', this.root);
    this.map = el('canvas', '', mm); this.map.width = 440; this.map.height = 440;
    this.ctx = this.map.getContext('2d');
    this.card = el('div', 'hud-card', this.root, `<b>Controls</b> <i>(H to hide)</i>
      <div><kbd>A</kbd><kbd>D</kbd> / mouse X · carve / bank</div>
      <div><kbd>W</kbd> climb (air) · hop (sand)</div>
      <div><kbd>S</kbd> dive (air) · tuck down (sand)</div>
      <div><kbd>Space</kbd>/<kbd>Shift</kbd> take off · hold to flap</div>
      <div><kbd>E</kbd> pump the sails · how you build speed on the sand</div>
      <div><kbd>F</kbd> fold wings, land · <kbd>R</kbd> reset to gate</div>
      <div><kbd>C</kbd> camera · <kbd>M</kbd> mute · <kbd>Esc</kbd> pause · <kbd>I</kbd> invert mouse</div>
      <div>Click to capture the mouse · gamepad: sticks, A flap, RT pump</div>`);
    this._toastT = 0;
    this._mapBase = null;
  }

  show(v) { this.root.classList.toggle('hidden', !v); }
  toggleCard() { this.card.classList.toggle('hidden'); }
  // a pickup should read as a quiet tick, not a flash across the screen
  stackTick(n) {
    this.pips.classList.remove('tick'); void this.pips.offsetWidth; this.pips.classList.add('tick');
    this.pipEls.forEach((p, i) => p.classList.toggle('on', i < n));
  }
  flash(text, t = 1.6, cls = '') { this.toast.textContent = text; this.toast.className = 'hud-toast on ' + cls; this._toastT = t; }
  bigText(t) { this.big.textContent = t || ''; this.big.classList.toggle('on', !!t); }

  _drawBase(gates) {
    const c = document.createElement('canvas'); c.width = c.height = 440;
    const g = c.getContext('2d'), S = 440 / (2300 * 2), O = 220;
    this._xf = (x, z) => [O + x * S, O + z * S];
    g.fillStyle = 'rgba(40,24,14,0.55)'; g.beginPath(); g.arc(220, 220, 218, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,226,170,0.85)'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
    COURSE.pts.forEach((p, i) => { const [x, y] = this._xf(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(120,70,40,0.9)'; g.lineWidth = 2.5; g.stroke();
    this._mapBase = c; this._gates = gates;
  }

  update(s) {
    const { racers, player, gates, nextGate, storms, time, lap, laps, position, heading, speed, agl, stacks, decay, mode, prompt, warn, stall, dt } = s;
    const tag = s.lone || s.endless ? '' : (s.region || '');
    if (this.region.textContent !== tag) this.region.textContent = tag;
    if (s.endless) {
      this.pos.innerHTML = `${(s.distance || 0).toFixed(1)}<small> km</small>`;
      this.lap.textContent = `ENDLESS · ${(s.gates || 0)} GATES`;
      this.time.textContent = `${fmtTime(Math.max(0, (s.sunset || 420) - (s.distance || 0) * 1000 / 1.6))} of sun`;
      this.board.innerHTML = `<div>score ${(s.score || 0).toFixed(1)}</div><div>best ${(s.best || 0).toFixed(1)}</div>`;
    } else if (s.lone) {
      this.pos.innerHTML = `${(s.distance || 0).toFixed(1)}<small> km</small>`;
      this.lap.textContent = `LONE · ${(s.regionName || '').toUpperCase()}`;
      this.time.textContent = `${fmtTime(Math.max(0, s.sunLeft || 0))} of sun`;
      this.board.innerHTML = `<div>best drift ${(+(localStorage.getItem('sod-lone-best') || 0)).toFixed(1)} km</div>`;
    } else {
      this.pos.innerHTML = `${ord(position)}<small>/${racers.length}</small>`;
      this.lap.textContent = `LAP ${Math.min(lap + 1, laps)}/${laps}`;
      this.time.textContent = fmtTime(time);
      this.board.innerHTML = s.order.map((r, i) => `<div class="${r.isPlayer ? 'me' : ''}"><i style="background:${r.color}"></i>${i + 1}. ${r.name}</div>`).join('');
    }
    const hd = ((s.compass % 360) + 360) % 360;
    this.tape.style.transform = `translateX(${-(360 + hd) * 4}px)`;
    let rel = s.gateBearing - hd; rel = ((rel + 540) % 360) - 180;
    this.gateMark.style.transform = `translateX(${Math.max(-170, Math.min(170, rel * 4))}px)`;
    this.gateMark.classList.toggle('off', Math.abs(rel) > 42);
    this.mode.textContent = mode;
    this.mode.className = 'hud-mode ' + mode.toLowerCase().replace(/[^a-z]/g, '');
    this.speed.innerHTML = `${Math.round(speed * 3.6)}<small> km/h</small>`;
    this.alt.innerHTML = `ALT ${Math.max(0, Math.round(agl))}<small> m</small>`;
    this.pipEls.forEach((p, i) => p.classList.toggle('on', i < stacks));
    this.decayFill.style.width = `${decay * 100}%`;
    this.stallBar.style.setProperty('--v', stall.toFixed(2)); this.stallBar.classList.toggle('on', stall > 0.05);
    const dg = s.draught || 0;
    this.draught.classList.toggle('on', dg > 0.02);
    this.draughtFill.style.width = `${Math.min(1, (s.draughtSev || 0)) * 100}%`;
    this.draughtLbl.textContent = dg > 0.02 ? 'TORNADO — pump out' : 'TORNADO';
    this.prompt.innerHTML = prompt || ''; this.prompt.classList.toggle('on', !!prompt);
    this.warn.innerHTML = warn || ''; this.warn.classList.toggle('on', !!warn);
    if (this._toastT > 0) { this._toastT -= dt; if (this._toastT <= 0) this.toast.classList.remove('on'); }
    // no course to map in an endless run
    if (s.endless) { this.map.parentElement.classList.add('hidden'); return; }
    this.map.parentElement.classList.remove('hidden');
    // minimap
    if (!this._mapBase) this._drawBase(gates);
    const g = this.ctx; g.clearRect(0, 0, 440, 440); g.drawImage(this._mapBase, 0, 0);
    for (const c of storms.cells) { const [x, y] = this._xf(c.x, c.z); const r = c.R * 440 / 4600; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(190,120,60,0.75)'); gr.addColorStop(1, 'rgba(190,120,60,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    gates.list.forEach((gt) => { const [x, y] = this._xf(gt.pos.x, gt.pos.z); g.fillStyle = gt.i === nextGate ? '#ffd27a' : gt.start ? '#ff6a4a' : 'rgba(255,240,210,0.6)'; g.beginPath(); g.arc(x, y, gt.i === nextGate ? 9 : 4.5, 0, Math.PI * 2); g.fill(); });
    for (const r of racers) {
      if (r.isPlayer) continue;
      const [x, y] = this._xf(r.pos.x, r.pos.z);
      g.fillStyle = r.color; g.strokeStyle = '#1a0f08'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const [px, py] = this._xf(player.pos.x, player.pos.z);
    g.save(); g.translate(px, py); g.rotate(-heading + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = '#1a0f08'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
    void time;
  }
}

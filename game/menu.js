// Ship select: roster list, live stats from each ship's built membranes and hull, laps, race button.
const el = (tag, cls, parent, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };

export class Menu {
  constructor(root, ships, { onSelect, onStart, onHover, regions = [] }) {
    this.root = el('div', 'menu', root);
    const head = el('div', 'menu-head', this.root, '<h1>Sea of Dust</h1><h2>Dune Regatta · sand-surf, take wing, race the storm</h2>');
    void head;
    const left = el('div', 'menu-list', this.root);
    this.items = ships.map((def, i) => {
      const b = el('button', 'ship-item', left, `<span class="n">${String(i + 1).padStart(2, '0')}</span><span class="t"><b>${def.name}</b><small>${def.archetype || ''}</small></span>`);
      b.onclick = () => { onSelect(def.id); };
      b.onmouseenter = () => onHover?.();
      return { def, b };
    });
    const right = el('div', 'menu-stats', this.root);
    this.title = el('div', 'st-title', right);
    this.sub = el('div', 'st-sub', right);
    this.facts = el('div', 'st-facts', right);
    this.bars = el('div', 'st-bars', right);
    this.busy = el('div', 'st-busy', right, 'Rigging the ship…');
    // mode: the race, or a lone drift through the regions
    const modeRow = el('div', 'st-modes', right);
    this.mode = 'race';
    this.modeBtns = [['race', 'Race'], ['lone', 'Lone'], ['endless', 'Endless']].map(([id, label]) => {
      const b = el('button', id === 'race' ? 'on' : '', modeRow, label);
      b.onclick = () => this.setMode(id);
      return { id, b };
    });
    this.regionRow = el('label', 'st-region', right, '<span>Start in</span>');
    this.regionSel = el('select', '', this.regionRow);
    for (const r of regions) this.regionSel.add(new Option(r.name, r.id));
    this.regionSel.value = regions.find((r) => r.id === 'dunes') ? 'dunes' : (regions[0]?.id || '');
    this.regionRow.style.display = 'none';
    const opts = el('div', 'st-opts', right);
    this.lapsLabel = el('span', '', opts, 'Laps');
    this.laps = 1;
    this.lapBtns = [1, 2, 3].map((n) => { const b = el('button', n === 1 ? 'on' : '', opts, String(n)); b.onclick = () => { this.laps = n; this.lapBtns.forEach((x, k) => x.classList.toggle('on', k + 1 === n)); }; return b; });
    this.go = el('button', 'go', right, 'Race ▶');
    this.go.onclick = () => onStart(this.mode, { laps: this.laps, region: this.regionSel.value });
    el('div', 'menu-foot', this.root, '← → or click to choose a ship · Enter to race · drag to turn the ship');
  }
  setMode(id) {
    this.mode = id;
    for (const { id: bid, b } of this.modeBtns) b.classList.toggle('on', bid === id);
    this.regionRow.style.display = id === 'lone' ? '' : 'none';
    this.lapsLabel.style.display = id === 'lone' ? 'none' : '';
    for (const b of this.lapBtns) b.style.display = id === 'lone' ? 'none' : '';
    this.go.textContent = id === 'lone' ? 'Drift ▶' : id === 'endless' ? 'Race the sun ▶' : 'Race ▶';
  }
  show(v) { this.root.classList.toggle('hidden', !v); }
  setBusy(b) { this.busy.classList.toggle('on', b); this.go.disabled = b; }
  select(id, info) {
    this.items.forEach(({ def, b }) => b.classList.toggle('on', def.id === id));
    if (!info) return;
    const { def, stats: S, M, craft } = info;
    this.title.textContent = def.name;
    this.sub.textContent = `${def.archetype || ''}${def.credit ? ' · ' + def.credit : ''}`;
    this.facts.innerHTML = `<div><b>${Math.round(M.sailArea)}</b> m² sail</div><div><b>${Math.round(M.wingArea)}</b> m² wing</div><div><b>${(M.mass / 1000).toFixed(0)}</b> t</div><div><b>${Math.round(M.L)}</b> m long</div>`;
    const bar = (label, v, note) => `<div class="bar"><span>${label}</span><i><em style="width:${Math.round(8 + v * 92)}%"></em></i><small>${note}</small></div>`;
    this.bars.innerHTML = bar('Top speed', S.speed, `${Math.round(craft.vCruise * 3.6)} km/h cruise`) + bar('Lift', S.lift, `takes off at ${Math.round(craft.vTakeoff * 3.6)} km/h`) + bar('Handling', S.handling, `${craft.rollRate.toFixed(2)} rad/s roll`) + bar('Sand grip', S.grip, `${(M.mass / M.L / 1000).toFixed(1)} t/m`);
  }
}

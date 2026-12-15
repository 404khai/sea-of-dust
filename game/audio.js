// GameAudio: fully procedural WebAudio soundscape for the sand race (no samples).
// Continuous layers are built once in start() and only have their params retargeted in update();
// one-shots build short-lived node graphs that disconnect themselves when their sources end.

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const PENT = [0, 3, 5, 7, 10];
const pent = (root, i) => root + 12 * Math.floor(i / 5) + PENT[((i % 5) + 5) % 5];
const sn = (t) => (Math.sin(t * 1.7) + 0.6 * Math.sin(t * 2.9 + 1.3) + 0.8 * Math.sin(t * 0.63 + 4)) / 2.4;
const rnd = (a, b) => a + Math.random() * (b - a);
const env = (p, t, a, peak, d, lo = 1e-4) => {
  p.setValueAtTime(lo, t); p.linearRampToValueAtTime(Math.max(peak, lo * 2), t + a); p.exponentialRampToValueAtTime(lo, t + a + d);
};

function noiseBuf(c, sec, gen, rms = 0.3) {
  const sr = c.sampleRate, n = Math.floor(sr * sec), F = Math.floor(sr * 0.05), b = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const a = gen(n + F, sr), d = b.getChannelData(ch);
    let s = 0;
    for (let i = 0; i < n; i++) {
      let v = a[i];
      if (i < F) { const w = (i / F) * Math.PI / 2; v = a[i] * Math.sin(w) + a[n + i] * Math.cos(w); }
      d[i] = v; s += v * v;
    }
    const k = rms / Math.sqrt(s / n || 1);
    for (let i = 0; i < n; i++) d[i] *= k;
  }
  return b;
}
const GEN = {
  white: (n) => Float32Array.from({ length: n }, () => Math.random() * 2 - 1),
  pink: (n) => {
    const o = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      o[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    }
    return o;
  },
  brown: (n) => {
    const o = new Float32Array(n); let b = 0, dc = 0;
    for (let i = 0; i < n; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; dc += (b - dc) * 0.0005; o[i] = b - dc; }
    return o;
  },
  crackle: (n, sr) => {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) if (Math.random() < 1800 / sr) {
      const a = (Math.random() < 0.5 ? -1 : 1) * (0.2 + 0.8 * Math.random() ** 3), L = 2 + (Math.random() * 6) | 0;
      for (let j = 0; j < L && i + j < n; j++) o[i + j] += a * (1 - j / L) * (j & 1 ? -0.6 : 1);
    }
    return o;
  },
};

// Desert canyon IR: pre-delay, discrete wall slaps, then a dark diffuse tail.
function canyonIR(c, T = 2.6) {
  const sr = c.sampleRate, n = Math.floor(sr * T), b = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let lp = 0;
    for (let i = Math.floor(sr * 0.012); i < n; i++) {
      const t = i / sr, k = 0.25 + 0.7 * (t / T);
      lp += ((Math.random() * 2 - 1) - lp) * (1 - k);
      d[i] = lp * Math.exp(-6.9 * t / T) * sstep(0.01, 0.12, t) * 0.5;
    }
    for (const [tt, a] of [[0.07, 0.5], [0.13, 0.35], [0.21, 0.3], [0.34, 0.22], [0.52, 0.15], [0.78, 0.09]]) {
      const i = Math.floor(sr * tt * (ch ? 1.09 : 0.93));
      for (let j = 0; j < 40; j++) d[i + j] += a * (Math.random() * 2 - 1) * (1 - j / 40);
    }
  }
  return b;
}

export class GameAudio {
  constructor() { this.ctx = null; this._m = false; this._v = 0.8; this._live = 0; this._last = new Map(); this._t = 0; }
  get muted() { return this._m; }
  get volume() { return this._v; }
  get reduction() { return this.ctx ? this.comp.reduction + this.lim.reduction : 0; }
  get voices() { return this._live; }
  setMuted(m) { this._m = !!m; this._gain(); }
  setVolume(v) { this._v = clamp(+v || 0); this._gain(); }
  _gain() { this.ctx && this.master.gain.setTargetAtTime(this._m ? 0 : this._v * this._v, this.ctx.currentTime, 0.05); }

  // Optional ctx lets tests render the whole engine into an OfflineAudioContext.
  async start(ctx) {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      this.ctx = ctx || new AC({ latencyHint: 'interactive' });
      this.offline = typeof OfflineAudioContext !== 'undefined' && this.ctx instanceof OfflineAudioContext;
      this._build();
    }
    if (!this.offline && this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    return this;
  }

  _build() {
    const c = this.ctx;
    const G = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g; };
    const B = (type, f, Q = 0.7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; };
    const O = (type, f, d = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d; o.start(); return o; };
    const lfo = (f, depth, param) => { const o = O('sine', f), g = G(depth); o.connect(g).connect(param); return o; };
    const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n.at(-1); };
    const dyn = (o) => { const d = c.createDynamicsCompressor(); for (const k in o) d[k].value = o[k]; return d; };
    this.buf = Object.fromEntries(Object.entries(GEN).map(([k, g]) => [k, noiseBuf(c, k === 'crackle' ? 3 : 4, g)]));
    const L = (k, rate = 1) => { const s = c.createBufferSource(); s.buffer = this.buf[k]; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 3); return s; };

    // master: gain -> glue compressor -> fast limiter -> soft-knee clip ceiling (0.97) -> out
    this.master = G(this._m ? 0 : this._v * this._v);
    this.comp = dyn({ threshold: -12, knee: 10, ratio: 3, attack: 0.008, release: 0.25 });
    this.lim = dyn({ threshold: -5, knee: 0, ratio: 20, attack: 0.001, release: 0.12 });
    const clip = c.createWaveShaper(), N = 2048, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
    clip.curve = cv; clip.oversample = '2x';
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048;
    chain(this.master, this.comp, G(0.6), this.lim, clip, this.analyser, c.destination); // trim offsets the compressor's auto make-up gain

    // world bus (ducked + muffled on pause); ui bus bypasses it; the reverb returns into the world
    this.world = G(1); this.muffle = B('lowpass', 20000, 0.5);
    chain(this.world, this.muffle, this.master);
    this.sfx = G(0.5); this.sfx.connect(this.world);
    this.uiBus = G(0.8); this.uiBus.connect(this.master);
    this.send = G(1); const verb = c.createConvolver(); verb.buffer = canyonIR(c);
    chain(this.send, B('highpass', 180), verb, G(0.55), this.world);

    const Ls = this.L = {};
    // (1) wind: pink noise body + narrow whistle
    Ls.wind = { bp: B('bandpass', 400, 0.6), lp: B('lowpass', 1500), g: G(), wb: B('bandpass', 1200, 9), wg: G() };
    chain(L('pink'), Ls.wind.bp, Ls.wind.lp, Ls.wind.g, this.world);
    chain(L('white'), Ls.wind.wb, Ls.wind.wg, this.world);
    // (2) sand: hiss + grains + chattering rumble
    Ls.sand = { hp: B('highpass', 2500, 0.5), hg: G(), grb: B('bandpass', 3500, 0.7), gg: G(), rlp: B('lowpass', 120, 0.9), rg: G(), am: G(0.7) };
    lfo(13, 0.3, Ls.sand.am.gain); lfo(5.3, 0.15, Ls.sand.am.gain);
    chain(L('white'), Ls.sand.hp, Ls.sand.hg, this.world);
    chain(L('crackle', 0.9), Ls.sand.grb, Ls.sand.gg, this.world);
    chain(L('brown'), Ls.sand.rlp, Ls.sand.am, Ls.sand.rg, this.world);
    // (3) sails: canvas flutter (AM'd band noise) + rigging hum; creaks are spawned stochastically
    Ls.sail = { bp: B('bandpass', 260, 1.4), am: G(0.5), g: G(), hb: B('bandpass', 700, 28), hg: G() };
    Ls.sail.f1 = lfo(9, 0.32, Ls.sail.am.gain); Ls.sail.f2 = lfo(13.7, 0.2, Ls.sail.am.gain);
    chain(L('pink'), Ls.sail.bp, Ls.sail.am, Ls.sail.g, this.world);
    chain(L('white'), Ls.sail.hb, Ls.sail.hg, this.world);
    // (4) storm: brown roar + sub, three wandering howls, sand-blast grit + hiss
    Ls.storm = { rg: G(), sg: G(), howl: [], grit: G(), hiss: G(), am: G(0.75) };
    lfo(0.21, 0.25, Ls.storm.am.gain);
    chain(L('brown'), B('lowpass', 420, 0.6), Ls.storm.am, Ls.storm.rg, this.world);
    chain(L('brown', 0.5), B('lowpass', 70, 0.9), Ls.storm.sg, this.world);
    [[380, 0.07, 140], [610, 0.11, 220], [930, 0.16, 330]].forEach(([f, r, d], i) => {
      const bp = B('bandpass', f, 16 + i * 4), g = G(), p = c.createStereoPanner(); p.pan.value = [-0.6, 0.5, 0][i];
      lfo(r, d, bp.frequency); lfo(r * 1.9 + 0.03, d * 0.35, bp.frequency);
      chain(L('pink'), bp, g, p, this.world); Ls.storm.howl.push(g);
    });
    chain(L('crackle', 1.15), B('highpass', 2200, 0.6), Ls.storm.grit, this.world);
    chain(L('white'), B('highpass', 5000, 0.5), Ls.storm.hiss, this.world);
    // (5) boost shimmer: detuned high partials with tremolo + air + low roar
    Ls.boost = { sh: G(), trem: G(0.6), air: G(), roar: G(), osc: [] };
    lfo(7.5, 0.4, Ls.boost.trem.gain);
    [81, 88, 91, 96, 100].forEach((m, i) => { const o = O(i % 2 ? 'triangle' : 'sine', hz(m), rnd(-8, 8)), g = G(0.25 / (1 + i * 0.4)); chain(o, g, Ls.boost.trem); Ls.boost.osc.push(o); });
    chain(Ls.boost.trem, Ls.boost.sh, this.world); Ls.boost.sh.connect(this.send);
    chain(L('white'), B('bandpass', 3200, 0.7), Ls.boost.air, this.world);
    chain(L('brown'), B('lowpass', 600, 0.8), Ls.boost.roar, this.world);
    // (6) stall: wobbling fifth through a soft lowpass
    Ls.stall = { g: G(), am: G(0.6) };
    lfo(2.3, 0.4, Ls.stall.am.gain);
    for (const [f, t] of [[330, 'triangle'], [494, 'sine']]) { const o = O(t, f); lfo(5.5, f * 0.025, o.frequency); chain(o, Ls.stall.am); }
    chain(Ls.stall.am, B('lowpass', 1400), Ls.stall.g, this.world);
    // (7) drone pad: A minor pentatonic, detuned saws, breathing filter
    Ls.drone = { g: G(), lp: B('lowpass', 520, 0.8) };
    lfo(0.031, 260, Ls.drone.lp.frequency);
    [45, 52, 57, 60, 67].forEach((m, i) => {
      const vg = G(0.5 / (1 + i * 0.3)); lfo(0.017 + i * 0.011, 0.45 / (1 + i * 0.3), vg.gain);
      for (const d of [-7, 6]) chain(O('sawtooth', hz(m), d + rnd(-2, 2)), vg);
      vg.connect(Ls.drone.lp);
    });
    chain(Ls.drone.lp, Ls.drone.g, this.world); Ls.drone.g.connect(this.send);
  }

  _p(p, v, tc = 0.08) {
    const l = this._last.get(p);
    if (l !== undefined && Math.abs(v - l) <= 0.004 * Math.abs(l) + 1e-5) return;
    this._last.set(p, v); p.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  update(dt, s = {}) {
    if (!this.ctx) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const T = (this._t += dt), L = this.L, P = (p, v, tc) => this._p(p, v, tc);
    const air = clamp((s.airspeed ?? s.speed ?? 0) / 100), spd = clamp((s.speed ?? 0) / 100), st = clamp(s.storm ?? 0);
    const load = clamp(s.sailLoad ?? 0), bo = clamp(s.boost ?? 0), stall = clamp(s.stall ?? 0), alt = Math.max(0, s.altitude ?? 0);
    const gust = 0.72 + 0.28 * sn(T * 0.35) + 0.1 * sn(T * 1.3 + 7), sg = 0.65 + 0.35 * sn(T * 0.8 + 3), duck = 1 - 0.45 * st;

    P(this.world.gain, s.paused ? 0.22 : 1, 0.12); P(this.muffle.frequency, s.paused ? 650 : 20000, 0.1);
    const w = L.wind, hi = sstep(5, 120, alt);
    P(w.g.gain, (0.035 + 0.62 * air ** 1.5 * gust) * duck, 0.12);
    P(w.bp.frequency, 220 + 1300 * air * gust + 200 * hi, 0.15); P(w.lp.frequency, 700 + 5200 * air + 900 * hi, 0.15);
    P(w.wg.gain, (0.004 + 0.09 * air ** 2 * gust ** 3) * duck, 0.15); P(w.wb.frequency, 800 + 1900 * air + 500 * sn(T * 0.5), 0.2);

    const sd = L.sand, k = s.surfing ? spd : 0, tc = s.surfing ? 0.05 : 0.25;
    P(sd.hg.gain, 0.14 * k ** 1.2, tc); P(sd.gg.gain, 0.3 * k ** 0.9, tc); P(sd.rg.gain, 0.5 * k ** 0.7, tc);
    P(sd.hp.frequency, 1600 + 3000 * k, 0.1); P(sd.rlp.frequency, 70 + 160 * k, 0.1);

    const sl = L.sail, wing = clamp(s.wingDeploy ?? 1), act = clamp(air * 1.6) * (0.4 + 0.6 * wing);
    P(sl.g.gain, 0.14 * act * (0.35 + 0.65 * load) * (0.7 + 0.3 * gust), 0.1);
    P(sl.f1.frequency, 5 + 17 * air + 4 * load, 0.2); P(sl.f2.frequency, 7.3 + 22 * air, 0.2);
    P(sl.bp.frequency, 180 + 260 * air, 0.2);
    P(sl.hg.gain, 0.06 * load ** 2 * air, 0.15); P(sl.hb.frequency, 520 + 500 * load + 200 * air, 0.3);
    if (!s.paused && load * act > 0.05 && Math.random() < dt * (0.25 + 2.2 * load * load)) this._creak(0.3 + 0.7 * load * Math.random());

    const so = L.storm;
    P(so.rg.gain, 0.9 * st ** 1.2 * sg, 0.2); P(so.sg.gain, 0.7 * st ** 1.5, 0.3);
    so.howl.forEach((g, i) => P(g.gain, 0.45 * st ** 1.6 * (0.6 + 0.4 * sn(T * (0.4 + i * 0.23) + i * 2)), 0.25));
    P(so.grit.gain, 0.5 * st ** 1.3 * (0.4 + 0.6 * sg), 0.1); P(so.hiss.gain, 0.18 * st ** 1.4 * sg, 0.15);

    const b = L.boost, n = Math.min(8, Math.max(0, s.stacks | 0));
    P(b.sh.gain, 0.09 * bo, 0.1); P(b.air.gain, 0.16 * bo * (0.8 + 0.2 * gust), 0.1); P(b.roar.gain, 0.35 * bo ** 1.5, 0.12);
    b.osc.forEach((o) => P(o.detune, n * 100, 0.3));

    P(L.stall.g.gain, 0.09 * sstep(0.5, 1, stall), 0.1);
    P(L.drone.g.gain, 0.035 * (1 - 0.75 * st) * (0.7 + 0.3 * hi), 0.6);
  }

  // ---------- one-shots ----------
  _voice(bus = this.sfx) {
    if (!this.ctx || this._live > 48) return null;
    const c = this.ctx, A = this, nodes = [], srcs = []; let done = 0; A._live++;
    const reg = (n) => (nodes.push(n), n), fin = () => { if (++done < srcs.length) return; for (const n of nodes) n.disconnect(); A._live--; };
    const src = (n, t0, t1, off) => { reg(n); srcs.push(n); n.onended = fin; n.start(t0, off); n.stop(t1); return n; };
    const V = {
      t: c.currentTime + 0.01,
      g: (v = 0) => { const g = reg(c.createGain()); g.gain.value = v; return g; },
      f: (type, f, Q = 0.7) => { const b = reg(c.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; },
      pan: (p = 0) => { const n = reg(c.createStereoPanner()); n.pan.value = p; return n; },
      osc: (type, f, t0, t1) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; return src(o, t0, t1); },
      noise: (k, t0, t1, rate = 1) => { const s = c.createBufferSource(); s.buffer = A.buf[k]; s.loop = true; s.playbackRate.value = rate; return src(s, t0, t1, Math.random() * 2.5); },
      chain: (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n.at(-1); },
      out: (n, send = 0.25, pan = 0) => {
        if (pan) { const p = V.pan(pan); n.connect(p); n = p; }
        n.connect(bus); if (send && bus !== A.uiBus) { const s = V.g(send); n.connect(s); s.connect(A.send); }
        return n;
      },
    };
    return V;
  }
  _bell(V, f, t, amp, dur, pan = 0, send = 0.4, R = [1, 2, 3.01, 4.17, 5.43], Am = [1, 0.32, 0.22, 0.12, 0.07]) {
    const bus = V.g(1); V.out(bus, send, pan);
    R.forEach((r, i) => { if (f * r > 16000) return; const o = V.osc('sine', f * r, t, t + dur + 0.05), g = V.g(); env(g.gain, t, 0.004 + 0.002 * i, amp * Am[i], dur / (1 + i * 0.7)); V.chain(o, g, bus); });
  }
  _brass(V, f, t, d, amp, pan = 0) {
    const lp = V.f('lowpass', f * 1.5, 2), g = V.g();
    lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 7, t + 0.06); lp.frequency.setTargetAtTime(f * 3.2, t + 0.07, 0.15);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.045); g.gain.setTargetAtTime(amp * 0.7, t + 0.05, 0.2); g.gain.setTargetAtTime(0, t + d, 0.12);
    for (const dt of [-8, 7, 0]) { const o = V.osc(dt ? 'sawtooth' : 'square', f, t, t + d + 0.8); o.detune.value = dt; V.chain(o, V.g(dt ? 0.4 : 0.15), lp); }
    V.chain(lp, g); V.out(g, 0.35, pan);
  }
  _drum(V, t, f0, amp, d = 0.5, pan = 0) {
    const o = V.osc('sine', f0, t, t + d + 0.05), g = V.g();
    o.frequency.setValueAtTime(f0 * 1.6, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.04); o.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + d);
    env(g.gain, t, 0.004, amp, d); V.chain(o, g); V.out(g, 0.3, pan);
    const lp = V.f('lowpass', 700), ng = V.g(); env(ng.gain, t, 0.003, amp * 0.8, 0.2); V.chain(V.noise('brown', t, t + 0.3), lp, ng); V.out(ng, 0.3, pan);
  }
  _creak(k = 0.5, t0) {
    const V = this._voice(); if (!V) return;
    const t = Math.max(t0 ?? 0, V.t), d = rnd(0.25, 0.65), o = V.osc('sawtooth', rnd(30, 60), t, t + d + 0.05), cv = new Float32Array(10);
    let f = o.frequency.value; for (let i = 0; i < 10; i++) cv[i] = f = clamp(f * rnd(0.85, 1.15), 22, 90);
    o.frequency.setValueCurveAtTime(cv, t, d);
    const g = V.g(), m = V.g(1);
    for (const [lo, hi, Q] of [[380, 700, 7], [1100, 1700, 9]]) V.chain(o, V.f('bandpass', rnd(lo, hi), Q), m);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * k, t + d * 0.3); g.gain.linearRampToValueAtTime(0.18 * k, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d);
    V.chain(m, g); V.out(g, 0.2, rnd(-0.5, 0.5));
  }

  flap(k = 0.7) {
    const V = this._voice(); if (!V) return; k = clamp(k);
    const t = V.t, d = 0.3 + 0.5 * k, pan = rnd(-0.15, 0.15);
    const lp = V.f('lowpass', 120, 1.4), g = V.g();
    lp.frequency.setValueAtTime(110, t); lp.frequency.exponentialRampToValueAtTime(380 + 520 * (1 - k * 0.4), t + 0.06 + 0.08 * k); lp.frequency.exponentialRampToValueAtTime(80, t + d);
    env(g.gain, t, 0.05 + 0.08 * k, 0.45 + 0.75 * k, d); V.chain(V.noise('brown', t, t + d + 0.1), lp, g); V.out(g, 0.22, pan);
    const bp = V.f('bandpass', 1100 + 900 * (1 - k), 0.8), am = V.g(0.55), lg = V.g(0.45), g2 = V.g();
    V.chain(V.osc('sine', 18 + 16 * (1 - k), t, t + d), lg, am.gain);
    env(g2.gain, t + 0.02, 0.05 + 0.04 * k, 0.12 + 0.18 * k, d * 0.8); V.chain(V.noise('white', t, t + d + 0.1), bp, am, g2); V.out(g2, 0.3, pan);
    const o = V.osc('sine', 75 - 25 * k, t, t + 0.5), go = V.g();
    o.frequency.exponentialRampToValueAtTime(34, t + 0.35); env(go.gain, t + 0.04, 0.03, 0.15 + 0.45 * k, 0.32); V.chain(o, go); V.out(go, 0.1);
  }

  sailSnap(k = 0.7) {
    const V = this._voice(); if (!V) return; k = clamp(k);
    const t = V.t, pan = rnd(-0.4, 0.4), hp = V.f('highpass', 600, 0.7), pk = V.f('peaking', 2400, 1.2), body = V.f('bandpass', 320, 1.6), g = V.g(), gb = V.g();
    pk.gain.value = 6; const nz = V.noise('white', t, t + 0.7);
    V.chain(nz, hp, pk, g); V.out(g, 0.45, pan); V.chain(nz, body, gb); V.out(gb, 0.3, pan);
    let tt = t, a = 0.5 + 0.7 * k;
    for (let j = 0, n = 2 + Math.round(3 * k); j < n; j++) {
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(a, tt + 0.002); g.gain.setTargetAtTime(0, tt + 0.002, 0.012 + 0.01 * k);
      gb.gain.setValueAtTime(0, tt); gb.gain.linearRampToValueAtTime(a * 1.6, tt + 0.004); gb.gain.setTargetAtTime(0, tt + 0.004, 0.03);
      tt += rnd(0.05, 0.085) * (j ? 1 : 1.4); a *= rnd(0.35, 0.55);
    }
  }

  jointClank(i = 0) {
    const V = this._voice(); if (!V) return; i = (i | 0) & 3;
    const t = V.t, base = [92, 118, 84, 132][i], clicks = 4 + i, sp = 0.024 + 0.005 * i, pan = [-0.5, 0.5, -0.25, 0.25][i];
    const rb = V.f('bandpass', 2800 + 450 * i, 3.5), rg = V.g(); V.chain(V.noise('white', t, t + clicks * sp + 0.05), rb, rg); V.out(rg, 0.15, pan);
    for (let j = 0; j < clicks; j++) { const tj = t + j * sp; rg.gain.setValueAtTime(0, tj); rg.gain.linearRampToValueAtTime(0.25 + 0.25 * j / clicks, tj + 0.001); rg.gain.setTargetAtTime(0, tj + 0.001, 0.004); }
    const tc = t + clicks * sp + 0.02;
    this._drum(V, tc, base, 0.8, 0.22, pan);
    const wb = V.f('bandpass', 520 + 80 * i, 3), wg = V.g(); env(wg.gain, tc, 0.002, 0.7, 0.09); V.chain(V.noise('white', tc, tc + 0.15), wb, wg); V.out(wg, 0.3, pan);
    const mg = V.g(1); V.out(mg, 0.35, pan);
    [4.1, 6.27, 9.7, 13.3].forEach((r, j) => { const o = V.osc('sine', base * r * (1 + 0.04 * i), tc, tc + 0.7), g = V.g(); env(g.gain, tc, 0.002, 0.09 / (1 + j * 0.5), 0.55 / (1 + j * 0.6)); V.chain(o, g, mg); });
  }

  takeoff() {
    const V = this._voice(); if (!V) return;
    const t = V.t, d = 2.4, bp = V.f('bandpass', 200, 0.8), g = V.g(), p = V.pan(-0.6);
    bp.frequency.setValueAtTime(180, t); bp.frequency.exponentialRampToValueAtTime(1900, t + 1.2); bp.frequency.exponentialRampToValueAtTime(500, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 1.0); g.gain.setTargetAtTime(0, t + 1.1, 0.4);
    p.pan.setValueAtTime(-0.6, t); p.pan.linearRampToValueAtTime(0.6, t + d);
    V.chain(V.noise('pink', t, t + d + 0.5), bp, g, p); V.out(p, 0.3);
    const hp = V.f('highpass', 3500, 0.5), hg = V.g(); hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(0.18, t + 1.2); hg.gain.setTargetAtTime(0, t + 1.3, 0.3);
    V.chain(V.noise('white', t, t + d + 0.3), hp, hg); V.out(hg, 0.2);
    const o = V.osc('sine', 40, t, t + d + 0.3), og = V.g(); o.frequency.exponentialRampToValueAtTime(72, t + 1.3);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.45, t + 0.8); og.gain.setTargetAtTime(0, t + 1.0, 0.35); V.chain(o, og); V.out(og, 0);
  }

  pickup(n = 1) {
    const V = this._voice(); if (!V) return; n = Math.max(0, n | 0);
    const t = V.t, pan = rnd(-0.2, 0.2);
    this._bell(V, hz(pent(81, n)), t, 0.5, 1.5, pan, 0.45, [1, 2, 3, 4.16, 5.43], [1, 0.45, 0.2, 0.15, 0.06]);
    this._bell(V, hz(pent(81, n + 2)), t + 0.075, 0.32, 1.3, -pan, 0.5);
    for (let j = 0; j < 5; j++) this._bell(V, hz(pent(93, n + j * 2)), t + 0.05 + j * 0.035 + rnd(0, 0.02), 0.06, 0.3, rnd(-0.6, 0.6), 0.5, [1], [1]);
  }

  boost() {
    const V = this._voice(); if (!V) return;
    const t = V.t, d = 1.5, lp = V.f('lowpass', 200, 1), g = V.g();
    lp.frequency.setValueAtTime(180, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.6); lp.frequency.exponentialRampToValueAtTime(400, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.3); g.gain.setTargetAtTime(0, t + 0.45, 0.3); V.chain(V.noise('brown', t, t + d + 0.3), lp, g); V.out(g, 0.2);
    const bp = V.f('bandpass', 600, 1.2), ag = V.g();
    bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(5500, t + 0.7);
    ag.gain.setValueAtTime(0, t); ag.gain.linearRampToValueAtTime(0.35, t + 0.45); ag.gain.setTargetAtTime(0, t + 0.6, 0.25); V.chain(V.noise('white', t, t + d + 0.3), bp, ag); V.out(ag, 0.3);
    for (let j = 0; j < 12; j++) this._bell(V, hz(pent(88, (Math.random() * 10) | 0)), t + 0.12 + j * 0.06 + rnd(0, 0.04), 0.05, 0.35, rnd(-0.7, 0.7), 0.6, [1, 2.76], [1, 0.3]);
  }

  checkpoint() {
    const V = this._voice(); if (!V) return; const t = V.t;
    this._bell(V, hz(88), t, 0.4, 1.4, -0.15, 0.5); this._bell(V, hz(93), t + 0.11, 0.4, 1.8, 0.15, 0.5); this._bell(V, hz(100), t + 0.22, 0.2, 1.6, 0, 0.6);
    const bp = V.f('bandpass', 900, 0.9), g = V.g(); bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 0.35);
    env(g.gain, t, 0.12, 0.25, 0.4); V.chain(V.noise('pink', t, t + 0.7), bp, g); V.out(g, 0.3);
  }

  wrongWay() {
    const V = this._voice(); if (!V) return; const t = V.t, lp = V.f('lowpass', 750, 5), g = V.g();
    for (const [f, ty] of [[98, 'sawtooth'], [103.8, 'sawtooth'], [49, 'square']]) {
      const o = V.osc(ty, f, t, t + 0.75); o.frequency.setValueAtTime(f, t + 0.3); o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.7); V.chain(o, V.g(ty === 'square' ? 0.3 : 0.5), lp);
    }
    for (const s of [0, 0.32]) { g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(0.35, t + s + 0.015); g.gain.setTargetAtTime(0, t + s + 0.18, 0.04); }
    V.chain(lp, g); V.out(g, 0.15);
  }

  countdown(n = 3) {
    const V = this._voice(); if (!V) return; const t = V.t;
    this._drum(V, t, 62, 0.8, 0.55);
    this._bell(V, hz(n <= 1 ? 72 : 69), t, 0.3, 0.9, 0, 0.4, [1, 2, 3, 4.2], [1, 0.5, 0.25, 0.1]);
    this._bell(V, hz(57), t, 0.18, 0.9, 0, 0.3, [1, 2, 3], [1, 0.3, 0.2]);
  }

  go() {
    const V = this._voice(); if (!V) return; const t = V.t;
    this._drum(V, t, 50, 1, 0.9);
    [81, 88, 93, 72].forEach((m, i) => this._bell(V, hz(m), t + i * 0.01, 0.2, 2.2, [-0.3, 0.3, 0, 0][i], 0.5));
    [57, 64, 69].forEach((m, i) => this._brass(V, hz(m), t, 0.5, 0.14, [-0.3, 0.3, 0][i]));
    const bp = V.f('bandpass', 400, 0.8), g = V.g(); bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(4000, t + 0.6);
    env(g.gain, t, 0.25, 0.5, 0.7); V.chain(V.noise('pink', t, t + 1.2), bp, g); V.out(g, 0.3);
  }

  finish(pos = 1) {
    const V = this._voice(); if (!V) return; const t = V.t, win = pos <= 1, podium = pos <= 3;
    const seq = win ? [[60, 0, 0.16], [67, 0.16, 0.16], [72, 0.32, 0.16], [76, 0.48, 1.6]] : podium ? [[67, 0, 0.2], [72, 0.22, 1.4]] : [[69, 0, 0.3], [67, 0.32, 0.3], [64, 0.64, 1.3]];
    for (const [m, s, d] of seq) this._brass(V, hz(m), t + s, d, win ? 0.16 : 0.13, rnd(-0.2, 0.2));
    const [, s0, d0] = seq.at(-1), tc = t + s0, chord = win ? [48, 55, 60, 64, 67] : podium ? [48, 55, 60, 64] : [45, 52, 57, 60];
    chord.forEach((m, i) => this._brass(V, hz(m), tc, d0, 0.08, (i - 2) * 0.2));
    if (win) [0, 0.16, 0.32].forEach((s) => this._drum(V, t + s, 70, 0.4, 0.25));
    this._drum(V, tc, win ? 52 : 46, 1, 1.4);
    if (podium) [84, 88, 91, 96].forEach((m, i) => this._bell(V, hz(m), tc + 0.05 + i * 0.07, 0.1, 2.4, (i - 1.5) * 0.35, 0.6));
    const hp = V.f('highpass', 6000, 0.5), cg = V.g(); env(cg.gain, tc, 0.01, win ? 0.25 : 0.12, 2.2); V.chain(V.noise('white', tc, tc + 2.5), hp, cg); V.out(cg, 0.5);
  }

  impact(k = 0.7) {
    const V = this._voice(); if (!V) return; k = clamp(k); const t = V.t;
    const o = V.osc('sine', 72, t, t + 0.6), og = V.g(); o.frequency.exponentialRampToValueAtTime(30, t + 0.4); env(og.gain, t, 0.004, 0.3 + 0.45 * k, 0.45); V.chain(o, og); V.out(og, 0.15);
    const lp = V.f('lowpass', 300 + 400 * k, 0.8), g = V.g(); env(g.gain, t, 0.004, 0.4 + 0.5 * k, 0.35 + 0.2 * k); V.chain(V.noise('brown', t, t + 0.8), lp, g); V.out(g, 0.35);
    const hp = V.f('highpass', 1400, 0.7), cg = V.g(); env(cg.gain, t, 0.001, 0.5 * k, 0.07); V.chain(V.noise('white', t, t + 0.2), hp, cg); V.out(cg, 0.4);
    const bp = V.f('bandpass', 3200, 0.6), sg = V.g(); env(sg.gain, t + 0.01, 0.03, 0.22 * k, 0.7); V.chain(V.noise('crackle', t, t + 1), bp, sg); V.out(sg, 0.3, rnd(-0.3, 0.3));
    this._creak(0.4 + 0.6 * k, t + 0.1); if (k > 0.5) this._creak(0.5 * k, t + 0.45);
  }

  ui(kind = 'select') {
    const V = this._voice(this.uiBus); if (!V) return; const t = V.t;
    if (kind === 'hover') {
      const o = V.osc('sine', 1900, t, t + 0.06), g = V.g(); env(g.gain, t, 0.002, 0.05, 0.04); V.chain(o, g); V.out(g, 0);
      const b = V.f('bandpass', 4200, 3), ng = V.g(); env(ng.gain, t, 0.001, 0.08, 0.015); V.chain(V.noise('white', t, t + 0.05), b, ng); V.out(ng, 0);
    } else {
      const back = kind === 'back', o = V.osc('triangle', back ? 880 : 620, t, t + 0.25), g = V.g();
      o.frequency.exponentialRampToValueAtTime(back ? 500 : 990, t + 0.07); env(g.gain, t, 0.004, 0.16, 0.16); V.chain(o, g); V.out(g, 0);
      const b = V.f('bandpass', back ? 900 : 1300, 6), ng = V.g(); env(ng.gain, t, 0.001, 0.5, 0.03); V.chain(V.noise('white', t, t + 0.08), b, ng); V.out(ng, 0);
    }
  }
}

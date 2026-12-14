#!/usr/bin/env node
// Real-window frame-rate gate: opens a visible (non-headless) Chrome window, loads each ship with
// wind + airflow on, and measures frames over a window with requestAnimationFrame.
//   node fps.mjs --base http://127.0.0.1:5317/airships/ --ships dauntless,shark [--seconds 5] [--min 60]
// Reports fps, worst frame, physics ms/step, and the last 240 frames' long gaps split into our sim
// and render ms (window.__perf). Exit 1 if any ship < --min.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
// --base, else PORT (the same variable serve.mjs reads), so a second app on another port is never gated by mistake
const base = args.base || `http://127.0.0.1:${process.env.PORT || 5317}/airships/`;
const ships = String(args.ships || '').split(',').filter(Boolean);
const seconds = Number(args.seconds || 5), min = Number(args.min || 60);
const query = args.query || 'wind=1&speed=16&gust=0.35&flow=1';
const chrome = [args.chrome, process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
const port = 9800 + Math.floor(Math.random() * 100);
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airship-fps-'))}`, '--window-size=1440,900', '--window-position=40,40',
  '--no-first-run', '--no-default-browser-check', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 100 && !wsUrl; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); wsUrl = l.find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch {} await sleep(150); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
await send('Page.enable'); await send('Page.bringToFront');
const rows = []; let ok = true;
for (const s of ships) {
  await send('Page.navigate', { url: `${base}?ship=${s}&${query}` });
  for (let i = 0; i < 300 && !(await ev('window.__ready === true')); i++) await sleep(100);
  await sleep(4000);
  const r = await ev(`new Promise((res) => { let n = 0, t0 = performance.now(), last = t0, worst = 0;
    const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ${seconds * 1000}) requestAnimationFrame(f); else res({ fps: (n - 1) * 1000 / (t - t0), worstMs: worst, dpr: devicePixelRatio }); };
    requestAnimationFrame(f); })`);
  // attribute the worst frames: gap vs our sim and render time in that frame
  r.long = await ev(`(() => { const F = window.__perf?.frames; if (!F) return []; const out = []; for (let k = 0; k < F.length; k += 4) if (F[k + 1] > 25) out.push([F[k + 1], F[k + 2], F[k + 3]].map((v) => +v.toFixed(1))); return out.sort((a, b) => b[0] - a[0]).slice(0, 3); })()`);
  r.simMs = await ev(`(() => { const t = performance.now(); for (let i = 0; i < 60; i++) window.__hub.ship.step(1 / 60, window.__hub.wind); return (performance.now() - t) / 60; })()`);
  rows.push({ ship: s, ...r });
  const pass = r.fps >= min - 0.5; // a 60 Hz vsync cap measures 59.9–60.0
  if (!pass) ok = false;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${s.padEnd(10)} ${r.fps.toFixed(1)} fps  worst ${r.worstMs.toFixed(1)} ms  physics ${r.simMs?.toFixed(2)} ms/step  dpr ${r.dpr}${r.long?.length ? `  long frames [gap, sim, render] ${JSON.stringify(r.long)}` : ''}`);
}
ws.close(); proc.kill();
process.exit(ok ? 0 : 1);

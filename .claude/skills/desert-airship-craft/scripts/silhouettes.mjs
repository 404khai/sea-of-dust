#!/usr/bin/env node
// Silhouette-fidelity gate: for each ship, search the camera that best matches its reference, then
// compare the render's alpha silhouette with the reference's (white background thresholded) after
// cropping both to their bounding boxes. Reports IoU and writes a difference overlay per ship.
//   node silhouettes.mjs --ships shark,dragon [--min <floor, default 0 = report only>] [--out renders/round5] [--daz 60]
// Exit 1 if any ship is below --min.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
// --base, else PORT (the same variable serve.mjs reads), so a second app on another port is never gated by mistake
const base = args.base || `http://127.0.0.1:${process.env.PORT || 5317}/airships/`;
const ships = String(args.ships || '').split(',').filter(Boolean);
// no --min: report only (IoU against illustrated art is a relative, no-regression metric)
const min = Number(args.min ?? 0), out = args.out || null, daz = Number(args.daz ?? 60);
if (out) mkdirSync(out, { recursive: true });
const chrome = [args.chrome, process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
const port = 9700 + Math.floor(Math.random() * 100);
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airship-sil-'))}`,
  '--headless=new', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1400,900', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 120 && !wsUrl; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); wsUrl = l.find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch {} await sleep(150); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
await send('Page.enable');
const rows = []; let ok = true;
for (const s of ships) {
  await send('Page.navigate', { url: `${base}?ship=${s}&silhouette=1&manual=1&warm=180&hud=0&flow=0` });
  for (let i = 0; i < 400 && !(await ev('window.__ready === true')); i++) await sleep(100);
  const ref = await ev('(() => { const d = window.__hub.ship.def; return new URL(d.reference, location.href).href; })()');
  const r = await ev(`window.__silBest(${JSON.stringify(ref)}, { daz: ${daz} })`);
  if (!r || r.iou < 0) { console.log(`FAIL ${s}: no silhouette`); ok = false; continue; }
  rows.push(r);
  if (r.iou < min) ok = false;
  console.log(`${r.iou >= min ? 'ok  ' : 'FAIL'} ${s.padEnd(10)} IoU ${r.iou.toFixed(3)}  az ${String(r.az).padStart(4)}°  el ${String(r.el).padStart(3)}°  ref px ${r.refPx}  ship px ${r.shipPx}${r.el === -16 || r.el === 44 || Math.abs(r.az - r.baseline.az) >= daz ? '  (edge: lower bound, widen the search)' : ''}`);
  if (out) writeFileSync(join(out, `${s}-iou.png`), Buffer.from(String(r.overlay).split(',')[1], 'base64'));
}
if (out) writeFileSync(join(out, 'silhouette-iou.json'), JSON.stringify(rows.map(({ overlay, ...r }) => r), null, 2));
ws.close(); proc.kill();
process.exit(ok ? 0 : 1);

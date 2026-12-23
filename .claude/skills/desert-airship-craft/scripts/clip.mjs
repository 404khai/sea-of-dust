#!/usr/bin/env node
// Pose-swept clipping gate (skill v2): `--attach` proves a part is joined to the body, this proves a
// part stays OUT of another part while the air moves. It sweeps a pose set over wind speed and
// direction, asks the page for the touching-part graph at each pose (`window.__contacts`, which reuses
// engine/attach.js's triangle grid), and fails on any contact that does not exist at rest.
//
//   node clip.mjs --base http://127.0.0.1:5317/airships/ --ships dauntless,manta --out renders
//   options: --poses 40  --tick 90  --tol 0.02  --hop 2  --chrome <path>
//
// Adjacency is the rest-pose contact graph within `hop` edges: a batten that already rests on its sail
// may keep touching it, but a spar that only reaches a canvas at 30 m/s is a clip.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
const base = args.base || `http://127.0.0.1:${process.env.PORT || 5317}/airships/`;
const out = args.out || 'renders';
const ships = String(args.ships || 'dauntless,raider,shark,trident,manta,dragon,ashdhow').split(',').filter(Boolean);
const TICK = Number(args.tick || 70);
const TOL = Number(args.tol || 0.02);
const HOP = Number(args.hop || 2);
const want = Number(args.poses || 40);
const [W, H] = [1200, 800];
mkdirSync(out, { recursive: true });

// the pose set: wind speed x direction, plus the gust-front reversal the stress gate uses
const speeds = args.quick ? [0, 16, 35] : [0, 8, 16, 24, 35];
const dirs = args.quick ? [0, 90, 180, 270] : [0, 45, 90, 135, 180, 225, 270, 315];
const poses = [];
for (const s of speeds) for (const d of dirs) poses.push({ speed: s, fromDeg: d });
if (want > poses.length) for (const d of dirs) poses.push({ speed: 35, fromDeg: d, reverse: true });
const usePoses = poses.slice(0, want);

const chrome = [args.chrome, process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => existsSync(p));
if (!chrome) { console.error('No Chrome found; pass --chrome'); process.exit(2); }

const port = 9800 + Math.floor(Math.random() * 400);
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airship-clip-'))}`,
  `--window-size=${W},${H}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function endpoint() {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); const l = await r.json(); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {}
    await sleep(150);
  }
  throw new Error('chrome did not start');
}
const ws = new WebSocket(await endpoint());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const report = { base, tol: TOL, hop: HOP, poses: usePoses.length, ships: [], ok: true };
for (const shipId of ships) {
  await send('Page.navigate', { url: `${base}?ship=${shipId}&manual=1&wind=0&warm=90&hud=0` });
  let ready = false;
  for (let i = 0; i < 300 && !ready; i++) { await sleep(100); ready = await evaluate('window.__ready === true').catch(() => false); }
  if (!ready) { console.log(`FAIL ${shipId}: page never became ready`); report.ok = false; report.ships.push({ ship: shipId, error: 'not ready' }); continue; }

  const rest = await evaluate('JSON.stringify(window.__contacts({ tol: ' + TOL + ' }))').then(JSON.parse);
  const restSet = new Set(rest.pairs);
  // adjacency over the rest contact graph
  const adj = new Map();
  const push = (a, b) => { if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set()); adj.get(a).add(b); adj.get(b).add(a); };
  for (const p of rest.pairs) { const [a, b] = p.split('|'); push(a, b); }
  const allowed = new Set(restSet);
  for (const a of adj.keys()) {
    let frontier = new Set([a]);
    for (let h = 0; h < HOP; h++) {
      const next = new Set();
      for (const n of frontier) for (const m of adj.get(n) || []) if (m !== a) next.add(m);
      for (const m of next) { allowed.add(a < m ? `${a}|${m}` : `${m}|${a}`); }
      frontier = next;
    }
  }
  const labels = new Map(rest.labels.map((l) => [l.id, l]));
  const found = [];
  let worstPose = null;
  for (const [i, pose] of usePoses.entries()) {
    const expr = `window.__setWind({ fromDeg: ${pose.fromDeg}, speed: ${pose.speed} }); ${pose.reverse ? 'window.__burst(1.5);' : ''} window.__tick(${TICK}); JSON.stringify(window.__contacts({ tol: ${TOL} }))`;
    const r = JSON.parse(await evaluate(expr));
    if (args.verbose) process.stdout.write(`  pose ${i + 1}/${usePoses.length} ${pose.speed}m/s@${pose.fromDeg}°: ${r.pairs.length} pairs\n`);
    const fresh = r.pairs.filter((p) => !allowed.has(p));
    if (fresh.length) {
      worstPose = worstPose ?? pose;
      for (const p of fresh) {
        const [a, b] = p.split('|');
        found.push({ pose: i, speed: pose.speed, fromDeg: pose.fromDeg, a: labels.get(a) || { id: a }, b: labels.get(b) || { id: b } });
      }
    }
  }
  const dedup = new Map();
  for (const f of found) {
    const k = `${f.a.id}|${f.b.id}`;
    if (!dedup.has(k)) dedup.set(k, { pair: [f.a, f.b], poses: [f.pose], worst: f });
    else dedup.get(k).poses.push(f.pose);
  }
  const newContacts = [...dedup.values()].map((v) => ({ a: v.pair[0], b: v.pair[1], poses: v.poses.length, worst: { speed: v.worst.speed, fromDeg: v.worst.fromDeg } }));
  if (newContacts.length) report.ok = false;
  report.ships.push({ ship: shipId, restPairs: rest.pairs.length, parts: rest.parts, newContacts });
  console.log(`${newContacts.length ? 'FAIL' : 'ok  '} ${shipId}  rest pairs=${rest.pairs.length} parts=${rest.parts} newContacts=${newContacts.length}`);
  for (const c of newContacts.slice(0, 8)) {
    console.log(`     clip ${c.a.src} (${c.a.kind}) x ${c.b.src} (${c.b.kind}) at ${c.worst.speed} m/s from ${c.worst.fromDeg}°, ${c.poses} pose(s)`);
  }
}
writeFileSync(join(out, 'clip-check.json'), JSON.stringify(report, null, 2));
ws.close(); proc.kill();
console.log(report.ok ? 'clip gate ok' : 'clip gate FAILED');
process.exit(report.ok ? 0 : 1);

#!/usr/bin/env node
// Headless-Chrome capture + QA gate for the mech workshop, over the Chrome DevTools Protocol.
// No npm dependencies: it speaks CDP over a raw WebSocket and drives the page's own hooks.
//
//   node mechs/tools/capture.mjs --base http://127.0.0.1:5321/mechs/ --out renders
//   node mechs/tools/capture.mjs --jobs jobs.json          # [{ name, query, eval, size }]
//   options: --chrome <path> --size 1600x1000 --leak --ok-on-fail
//
// Fails on: page not ready, JS exceptions, console errors, off-host requests, HTTP >= 400, and any
// telemetry field the workshop declares as a hard budget (see BUDGET below).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
const base = args.base || `http://127.0.0.1:${process.env.PORT || 5321}/mechs/`;
const out = args.out || 'renders';
const [W, H] = String(args.size || '1600x1000').split('x').map(Number);
const chrome = [args.chrome, process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => existsSync(p));
if (!chrome) { console.error('No Chrome found; pass --chrome'); process.exit(2); }
mkdirSync(out, { recursive: true });

// hard budgets the workshop promises
const BUDGET = { footSlip: 0.0006, groundErr: 0.001, pistonOverlap: 2.0, legReach: 1.0 };

const jobs = args.jobs ? JSON.parse(readFileSync(args.jobs, 'utf8')) : [
  { name: 'hero', query: 'manual=1&view=hero', eval: 'window.__hero("hero")', size: [1600, 1000] },
  { name: 'closeup', query: 'manual=1&view=close', eval: 'window.__hero("close")', size: [1600, 1000] },
];

const port = 9400 + Math.floor(Math.random() * 500);
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'mech-cdp-'))}`,
  `--window-size=${W},${H}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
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
const events = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  else if (m.method) events.push(m);
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
const host = new URL(base).host;
const report = { base, jobs: [], ok: true };

for (const job of jobs) {
  events.length = 0;
  const [jw, jh] = job.size || [W, H];
  await send('Emulation.setDeviceMetricsOverride', { width: jw, height: jh, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${base}?${job.query || ''}` });
  let ready = false;
  for (let i = 0; i < 400 && !ready; i++) {
    await sleep(100);
    ready = await evaluate('window.__ready === true').catch(() => false);
    if (!ready && i > 40 && events.some((e) => e.method === 'Runtime.exceptionThrown')) break;
  }
  if (ready && job.eval) await evaluate(job.eval);
  if (ready && job.warm) await evaluate(`window.__tick(${job.warm})`);
  const tele = ready ? await evaluate('JSON.stringify(window.__hub.getTelemetry())').then(JSON.parse) : null;
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(out, `${job.name}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
    .map((e) => e.params.exceptionDetails?.exception?.description || e.params.entry?.text || e.params.args?.map((a) => a.value).join(' '));
  const offHost = events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url).filter((u) => /^https?:/.test(u) && new URL(u).host !== host);
  const bad = events.filter((e) => e.method === 'Network.responseReceived' && e.params.response.status >= 400).map((e) => `${e.params.response.status} ${e.params.response.url}`);
  const budget = [];
  const atLeast = new Set(['pistonOverlap']);
  if (tele) for (const [k, v] of Object.entries(BUDGET)) {
    if (typeof tele[k] !== 'number') continue;
    if (atLeast.has(k) ? tele[k] < v : tele[k] > v) budget.push(`${k}=${tele[k]} (budget ${atLeast.has(k) ? '>=' : '<='} ${v})`);
  }
  const failed = !ready || errors.length || offHost.length || bad.length || budget.length;
  if (failed) report.ok = false;
  report.jobs.push({ name: job.name, file, ready, errors, offHost, bad, budget, telemetry: tele });
  console.log(`${failed ? 'FAIL' : 'ok  '} ${job.name}${tele ? `  slip=${tele.footSlip} err=${tele.groundErr} piston=${tele.pistonOverlap} reach=${tele.legReach} calls=${tele.drawCalls} tris=${tele.triangles}` : ''}${errors.length ? ' errors=' + errors.join(' | ') : ''}${bad.length ? ' http=' + bad.join(',') : ''}${offHost.length ? ' offhost=' + offHost.join(',') : ''}${budget.length ? ' budget=' + budget.join(',') : ''}`);
}

if (args.leak) {
  const r = await evaluate('JSON.stringify(window.__leakCheck())').then(JSON.parse);
  if (!r || !r.after || !r.baseline) { console.error('FAIL leak hook returned no counts'); process.exit(1); }
  const leak = r.after.g !== r.baseline.g || r.after.t !== r.baseline.t;
  report.leak = { ...r, leak };
  if (leak) report.ok = false;
  console.log(`${leak ? 'FAIL' : 'ok  '} leak base=${JSON.stringify(r.baseline)} after=${JSON.stringify(r.after)}`);
}
writeFileSync(join(out, 'qa-report.json'), JSON.stringify(report, null, 2));
ws.close(); proc.kill();
process.exit(report.ok ? 0 : 1);

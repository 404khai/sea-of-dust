#!/usr/bin/env node
// Zero-dependency headless-Chrome capture + QA gate over the Chrome DevTools Protocol.
// Renders each ship with wind off and wind on (or custom jobs), saves PNGs, and fails on
// JS errors, off-host network requests, 404s, or cloth NaNs.
//
//   node capture.mjs --base http://127.0.0.1:5317/airships/ --out ./renders --ships dauntless,shark
//   node capture.mjs --base ... --out ... --jobs jobs.json      # [{ name, query, eval }]
//   options: --chrome <path> --size 1440x900 --leak (also run window.__leakCheck) --hero (1440p 3/4 close-up per ship)
//            --stress (35 m/s full gust, 180° reversal + gust front, 600 ticks; must stay NaN-free)
//            --attach (on each wind-off job: every static part must touch the main body within 2 cm; see engine/attach.js)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
// --base, else PORT (the same variable serve.mjs reads), so a second app on another port is never gated by mistake
const base = args.base || `http://127.0.0.1:${process.env.PORT || 5317}/airships/`;
const out = args.out || './renders';
const [W, H] = String(args.size || '1440x900').split('x').map(Number);
const chromePaths = [args.chrome, process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
const chrome = chromePaths.find((p) => existsSync(p));
if (!chrome) { console.error('No Chrome found; pass --chrome'); process.exit(2); }
mkdirSync(out, { recursive: true });

// v2 assertions: the numbers the QA report writes must be true, not just present. Bounds are per wind
// speed; a job's query carries `speed=N`.
const ASSERT = {
  jsErrors: [0, 0], networkErrors: [0, 0], clothNaN: [0, 0],
  heelDeg: { 15: [3, 22], 0: [-0.5, 0.5] },
  billowM: { 16: [0.15, 1.6] },
  shadeMax: [0, 0.75],
};
function assertJob(tele, query) {
  const fails = [];
  if (!tele) return ['no telemetry'];
  const speed = Number((String(query || '').match(/speed=(\d+(?:\.\d+)?)/) || [])[1] ?? NaN);
  for (const [k, v] of Object.entries(ASSERT)) {
    if (typeof tele[k] !== 'number') continue;
    if (Array.isArray(v)) { if (tele[k] < v[0] || tele[k] > v[1]) fails.push(`${k}=${tele[k]} outside [${v[0]}, ${v[1]}]`); continue; }
    const band = v[speed] || v[Math.round(speed)];
    if (band && (tele[k] < band[0] || tele[k] > band[1])) fails.push(`${k}=${tele[k]} at ${speed} m/s outside [${band[0]}, ${band[1]}]`);
  }
  return fails;
}

const HERO = !!args.hero;
let jobs;
if (args.jobs) jobs = JSON.parse(readFileSync(args.jobs, 'utf8'));
else {
  const ships = String(args.ships || '').split(',').filter(Boolean);
  jobs = ships.flatMap((s) => [
    ...(HERO ? [{ name: `${s}-hero`, query: `ship=${s}&manual=1&wind=1&speed=12&gust=0.3&warm=320&flow=0&hud=0&dof=1&hero=1`, size: [1440, 1440], eval: `__hero()` }] : []),
    { name: `${s}-wind-off`, query: `ship=${s}&manual=1&wind=0&warm=240&flow=0${args.attach ? '&attach=1' : ''}`, attach: !!args.attach },
    { name: `${s}-wind-on`, query: `ship=${s}&manual=1&wind=1&speed=16&gust=0.35&warm=420&flow=1` },
    ...(args.stress ? [{ name: `${s}-stress`, query: `ship=${s}&manual=1&wind=1&speed=35&gust=1&warm=300&flow=0`,
      eval: 'window.__setWind({ fromDeg: (window.__hub.wind.fromDeg + 180) % 360 }); window.__burst(1.5); window.__tick(600)' }] : []),
  ]);
}

const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(chrome, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airship-cdp-'))}`,
  `--window-size=${W},${H}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function endpoint() {
  for (let i = 0; i < 100; i++) {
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
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const host = new URL(base).host;
const report = { base, jobs: [], ok: true };
for (const job of jobs) {
  events.length = 0;
  const [jw, jh] = job.size || [W, H];
  await send('Emulation.setDeviceMetricsOverride', { width: jw, height: jh, deviceScaleFactor: 1, mobile: false });
  const url = `${base}?${job.query || ''}`;
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 400 && !ready; i++) {
    await sleep(100);
    ready = await evaluate('window.__ready === true').catch(() => false);
    if (!ready && i > 30 && events.some((e) => e.method === 'Runtime.exceptionThrown')) break;
  }
  let tele = null;
  if (ready && job.eval) await evaluate(job.eval);
  if (ready) tele = await evaluate('JSON.stringify(window.__hub.telemetry())').then(JSON.parse);
  const asserts = assertJob(tele, job.query);
  let attach = null;
  if (ready && job.attach) attach = await evaluate(`JSON.stringify(window.__detached({ tol: ${Number(args.tol) || 0.02} }))`).then(JSON.parse);
  await sleep(150);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(out, `${job.name}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
    .map((e) => e.params.exceptionDetails?.exception?.description || e.params.entry?.text || e.params.args?.map((a) => a.value).join(' '));
  const offHost = events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url).filter((u) => /^https?:/.test(u) && new URL(u).host !== host);
  const bad = events.filter((e) => e.method === 'Network.responseReceived' && e.params.response.status >= 400).map((e) => `${e.params.response.status} ${e.params.response.url}`);
  const failed = !ready || errors.length || offHost.length || bad.length || asserts.length || (tele && tele.clothNaN > 0) || (attach && attach.detached.length > 0);
  if (failed) report.ok = false;
  report.jobs.push({ name: job.name, file, ready, errors, offHost, bad, asserts, telemetry: tele, attach });
  console.log(`${failed ? 'FAIL' : 'ok  '} ${job.name}${tele ? ` lift=${(tele.liftN / 1000).toFixed(1)}kN drag=${(tele.dragN / 1000).toFixed(1)}kN heel=${tele.heelDeg.toFixed(1)}° billow=${tele.billowM.toFixed(2)}m nan=${tele.clothNaN}` : ''}${errors.length ? ' errors=' + errors.join(' | ') : ''}${bad.length ? ' http=' + bad.join(',') : ''}${offHost.length ? ' offhost=' + offHost.join(',') : ''}${asserts.length ? ' ASSERT=' + asserts.join('; ') : ''}${attach ? ` parts=${attach.parts} detached=${attach.detached.length}` : ''}`);
  for (const d of attach?.detached || []) console.log(`     detached ${d.parts} part(s) gap≈${d.gapM}m at [${d.center}] size [${d.size}] ${d.kinds.join('/')} ${d.src.join(' ; ')}`);
}
// Wind ladder: force must respond to wind. One ship, six speeds, monotone lift / drag / billow.
if (args.ladder) {
  const ladder = [0, 5, 10, 16, 25, 35];
  report.ladder = [];
  for (const shipId of String(args.ladder).split(',').filter((x) => x !== 'true')) {
    const rows = [];
    for (const speed of ladder) {
      await send('Page.navigate', { url: `${base}?ship=${shipId}&manual=1&wind=1&speed=${speed}&gust=0.2&warm=420&flow=0&hud=0` });
      let ready = false;
      for (let i = 0; i < 300 && !ready; i++) { await sleep(100); ready = await evaluate('window.__ready === true').catch(() => false); }
      const t = ready ? await evaluate('JSON.stringify(window.__hub.telemetry())').then(JSON.parse) : null;
      rows.push({ speed, liftN: t?.liftN ?? NaN, dragN: t?.dragN ?? NaN, billowM: t?.billowM ?? NaN, heelDeg: t?.heelDeg ?? NaN });
    }
    // Billow keeps a gravity droop at zero wind, so its floor is a plateau, not a zero; a tie within
    // 2% is a plateau, not a violation. Lift and drag get no such slack.
    const mono = (key) => rows.every((r, i) => {
      if (i === 0) return true;
      const prev = rows[i - 1][key];
      const slack = key === 'billowM' ? Math.max(0.02, Math.abs(prev) * 0.02) : 1e-6;
      return !(r[key] < prev - slack);
    });
    const okLadder = mono('liftN') && mono('dragN') && mono('billowM');
    if (!okLadder) report.ok = false;
    report.ladder.push({ ship: shipId, rows, monotone: { liftN: mono('liftN'), dragN: mono('dragN'), billowM: mono('billowM') } });
    console.log(`${okLadder ? 'ok  ' : 'FAIL'} ladder ${shipId}  ` + rows.map((r) => `${r.speed}m/s:L${(r.liftN / 1000).toFixed(1)}kN D${(r.dragN / 1000).toFixed(1)}kN B${r.billowM.toFixed(2)}m`).join('  '));
  }
}

if (args.leak) {
  const r = await evaluate('JSON.stringify(window.__leakCheck(6))').then(JSON.parse);
  const leak = r.per.some((p) => p.geometries !== r.base.geometries || p.textures !== r.base.textures);
  report.leak = { ...r, leak };
  if (leak) report.ok = false;
  console.log(`${leak ? 'FAIL' : 'ok  '} leak check base=${JSON.stringify(r.base)} last=${JSON.stringify(r.per.at(-1))}`);
}
writeFileSync(join(out, 'qa-report.json'), JSON.stringify(report, null, 2));
ws.close(); proc.kill();
process.exit(report.ok ? 0 : 1);

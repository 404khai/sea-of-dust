#!/usr/bin/env node
// Production smoke test: loads the deployed site in headless Chrome and fails on any 404, any console
// error, or a canvas that draws nothing.
//   node game/test/live.mjs [baseUrl]        default https://sea-of-dust-game.vercel.app
//   CHROME=/path/to/chrome to override the browser. Exits 1 when a route fails.
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const base = (process.argv[2] || 'https://sea-of-dust-game.vercel.app').replace(/\/$/, '');
const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!chrome) { console.error('No Chrome found; set CHROME=/path/to/chrome'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Minimal PNG reader for CDP screenshots (8-bit RGB/RGBA, non-interlaced): enough to look at pixels.
function decodePng(buf) {
  let off = 8, w = 0, h = 0, depth = 0, ctype = 0; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (depth !== 8 || (ctype !== 2 && ctype !== 6)) throw new Error(`unsupported png (depth ${depth}, type ${ctype})`);
  const bpp = ctype === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), stride = w * bpp;
  const out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0, v = line[x];
      cur[x] = f === 0 ? v : f === 1 ? (v + a) & 255 : f === 2 ? (v + b) & 255 : f === 3 ? (v + ((a + b) >> 1)) & 255
        : (v + (Math.abs(b - c) >= Math.abs(a - c) ? (Math.abs(a - b) >= Math.abs(b - c) ? a : b) : c)) & 255;
    }
  }
  return { w, h, bpp, data: out };
}

// how much of the frame the most common colour covers, and how many distinct colours are present
function pixelStats(png) {
  const counts = new Map(); let n = 0;
  for (let i = 0; i < png.data.length; i += png.bpp * 4) {
    const key = (png.data[i] >> 3 << 10) | (png.data[i + 1] >> 3 << 5) | (png.data[i + 2] >> 3);
    counts.set(key, (counts.get(key) || 0) + 1); n++;
  }
  const top = Math.max(...counts.values());
  return { distinct: counts.size, dominant: top / n };
}

const ROUTES = [
  { path: '/', name: 'landing', needs: ['.roster .ship', '.hero h1'] },
  { path: '/game', name: 'game (no slash)', ready: '!!window.__ready', needs: ['#ui'] },
  { path: '/game/', name: 'game', ready: '!!window.__ready', needs: ['#ui'] },
  { path: '/game?ship=dauntless', name: 'game deep link', ready: '!!window.__ready', needs: ['#ui'], check: `document.querySelector('.ship-item.on')?.textContent.includes('Dauntless')` },
  { path: '/game?ship=dragon', name: 'game deep link 2', ready: '!!window.__ready', needs: ['#ui'], check: `document.querySelector('.ship-item.on')?.textContent.includes('Wyrm')` },
  { path: '/game?mode=endless', name: 'endless mode', ready: '!!window.__ready', needs: ['#ui'], check: `!!document.querySelector('.st-modes')` },
  { path: '/airships', name: 'wind tunnel (no slash)', ready: '!!window.__hub', needs: ['canvas'] },
  { path: '/airships/', name: 'wind tunnel', ready: '!!window.__hub', needs: ['canvas'] },
  { path: '/airships?ship=dauntless', name: 'tunnel deep link', ready: '!!window.__hub', needs: ['canvas'], check: `document.body.textContent.includes('Dauntless')` },
  { path: '/airships/gallery.html', name: 'gallery', needs: ['.card'] },
];

async function openTab() {
  const port = 9600 + Math.floor(Math.random() * 300);
  const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'live-'))}`, '--window-size=900,600', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
  let wsUrl;
  for (let i = 0; i < 200 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch {} if (!wsUrl) await sleep(100); }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pend = new Map(); const events = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); return; }
    if (m.method) events.push(m);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable');
  return { send, evaluate, events, close: () => { ws.close(); proc.kill(); } };
}

async function check(route) {
  const tab = await openTab();
  const fails = [];
  try {
    await tab.send('Page.navigate', { url: base + route.path });
    for (let i = 0; i < 240 && !(await tab.evaluate('document.readyState === "complete"')); i++) await sleep(250);
    if (route.ready) for (let i = 0; i < 240 && !(await tab.evaluate(route.ready)); i++) await sleep(250);
    await sleep(1500);

    const bad = tab.events.filter((e) => e.method === 'Network.responseReceived' && e.params.response.status >= 400 && !/favicon\.ico$/.test(e.params.response.url))
      .map((e) => `${e.params.response.status} ${e.params.response.url}`);
    for (const b of bad) fails.push(`http ${b}`);
    const failed = tab.events.filter((e) => e.method === 'Network.loadingFailed' && !e.params.canceled)
      .map((e) => `${e.params.errorText} ${e.params.type || ''}`);
    for (const f of failed) fails.push(`request failed: ${f}`);
    for (const e of tab.events) {
      if (e.method === 'Runtime.exceptionThrown') fails.push(`exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`);
      if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') fails.push(`console error: ${e.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/favicon/.test(e.params.entry.url || '')) fails.push(`log error: ${e.params.entry.text} ${e.params.entry.url || ''}`);
    }
    for (const sel of route.needs || []) if (!(await tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`))) fails.push(`missing ${sel}`);
    if (route.check) { const v = await tab.evaluate(route.check); if (!v) fails.push(`${route.check} -> ${v}`); }

    const shot = await tab.send('Page.captureScreenshot', { format: 'png' });
    const png = decodePng(Buffer.from(shot.data, 'base64'));
    const { distinct, dominant } = pixelStats(png);
    // a blank or single-colour canvas has one dominant colour over nearly the whole frame
    if (distinct < 12 || dominant > 0.9) fails.push(`canvas looks blank: ${distinct} colours, dominant ${(dominant * 100).toFixed(0)}%`);
    return { name: route.name, path: route.path, fails, distinct, dominant };
  } catch (e) {
    return { name: route.name, path: route.path, fails: [`crash: ${e?.message || e}`], distinct: 0, dominant: 1 };
  } finally { tab.close(); }
}

console.log(`checking ${base}\n`);
const results = [];
for (const r of ROUTES) {
  const res = await check(r);
  results.push(res);
  console.log(`${res.fails.length ? 'FAIL' : 'ok  '} ${res.name.padEnd(22)} ${res.path.padEnd(30)} ${res.distinct} colours, dominant ${(res.dominant * 100).toFixed(0)}%`);
  for (const f of res.fails.slice(0, 8)) console.log(`     ✗ ${f}`);
}
const bad = results.filter((r) => r.fails.length).length;
console.log(`\n${results.length - bad}/${results.length} routes passed`);
process.exit(bad ? 1 : 0);

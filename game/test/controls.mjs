#!/usr/bin/env node
// Steering and surf-speed regression test: loads the game in headless Chrome for every ship and
// runs controls.page.js against the real input path.
//   node game/test/controls.mjs [shipId ...]      (CHROME=/path/to/chrome to override the browser)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ALL = ['dauntless', 'raider', 'ashdhow', 'trident', 'manta', 'dragon', 'shark', 'glider', 'esterlla'];
const ships = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!chrome) { console.error('No Chrome found; set CHROME=/path/to/chrome'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pageScript = readFileSync(join(here, 'controls.page.js'), 'utf8');
const port = 5400 + Math.floor(Math.random() * 400);
const server = spawn(process.execPath, [join(here, '..', 'serve.mjs'), String(port), '127.0.0.1'], { stdio: 'ignore' });

async function runShip(ship) {
  const dbg = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'sod-'))}`, '--window-size=480,270', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  try {
    let wsUrl;
    for (let i = 0; i < 200 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch {} if (!wsUrl) await sleep(100); }
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0; const pend = new Map();
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.value;
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/game/?autostart=1&dpr=0.4&ship=${ship}` });
    for (let i = 0; i < 1200 && !(await evaluate('!!window.__ready')); i++) await sleep(250);
    await evaluate(pageScript);
    let res;
    for (let i = 0; i < 1200 && !(res = await evaluate('window.__controlsResult')); i++) await sleep(250);
    ws.close();
    return res || { ship, fails: ['timed out'], log: [] };
  } finally { proc.kill(); }
}

await sleep(300);
let failed = 0;
const queue = [...ships], out = [];
await Promise.all(Array.from({ length: Math.min(3, ships.length) }, async () => { while (queue.length) { const s = queue.shift(); const r = await runShip(s); out.push(r); console.log(`\n${r.fails.length ? 'FAIL' : 'ok  '} ${s}\n  ${r.log.join('\n  ')}${r.fails.length ? '\n  ✗ ' + r.fails.join('\n  ✗ ') : ''}`); failed += r.fails.length ? 1 : 0; } }));
server.kill();
console.log(`\n${ships.length - failed}/${ships.length} ships passed`);
process.exit(failed ? 1 : 0);

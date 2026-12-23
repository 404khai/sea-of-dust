#!/usr/bin/env node
// Zero-dependency static server for the game (serves the repo root so game/ can reach airships/).
//   node game/serve.mjs [port=5320] [host=0.0.0.0]   then open http://<host>:<port>/  (race at /game/)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || process.env.PORT || 5320), host = process.argv[3] || process.env.HOST || '0.0.0.0';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream' };
createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(root, p));
    if (!file.startsWith(root) || p.includes('/.git')) { res.writeHead(403).end(); return; }
    let s = await stat(file).catch(() => null);
    const search = new URL(req.url, 'http://x').search; // keep ?ship=… and friends through redirects
    if (s?.isDirectory()) { if (!p.endsWith('/')) { res.writeHead(301, { Location: p + '/' + search }).end(); return; } file = join(file, 'index.html'); s = await stat(file).catch(() => null); }
    if (!s) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500).end(String(e)); }
}).listen(port, host, () => console.log(`Sea of Dust: http://${host}:${port}/  (race at /game/, wind tunnel at /airships/)`));

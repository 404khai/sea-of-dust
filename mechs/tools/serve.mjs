#!/usr/bin/env node
// Zero-dependency static server for the mech workshop. Binds 127.0.0.1 by default and refuses any
// path that escapes the served root (mechanical-3d-craft Law 7: path-traversal guard).
//   node mechs/tools/serve.mjs [port] [host]
import { createServer } from 'node:http';
import { createReadStream, statSync, realpathSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(new URL('../..', import.meta.url).pathname);
const port = Number(process.argv[2] || process.env.PORT || 5321);
const host = process.argv[3] || process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.md': 'text/markdown; charset=utf-8' };

createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end('bad request'); }
  if (p.includes('..')) { res.writeHead(403); return res.end('forbidden'); }
  let file = join(root, normalize(p));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
  try {
    let real = realpathSync(file);
    if (!real.startsWith(realpathSync(root))) { res.writeHead(403); return res.end('forbidden'); }
    if (statSync(real).isDirectory()) {
      // Mirror the host's trailingSlash: true, so /mechs redirects to /mechs/ exactly as it does live.
      if (!p.endsWith('/')) { res.writeHead(308, { Location: p + '/' }); return res.end(); }
      real = join(real, 'index.html');
    }
    const st = statSync(real);
    res.writeHead(200, { 'Content-Type': TYPES[extname(real)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
    createReadStream(real).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  }
}).listen(port, host, () => console.log(`mechs: http://${host}:${port}/mechs/`));

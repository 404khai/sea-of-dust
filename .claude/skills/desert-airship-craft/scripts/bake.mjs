#!/usr/bin/env node
// Bake every ship's sculpts (def.sculpts) into ships/baked/<ship>.<name>.bin so the browser loads
// finished geometry instead of meshing signed-distance fields at startup.
//   node bake.mjs [appDir=airships] [--ships a,b] [--check]   (--check: exit 1 if any bake is missing/stale)
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) { console.log('usage: node bake.mjs [app=airships] [--ships a,b] [--check] [--force]'); process.exit(0); }
const app = resolve(argv.find((a) => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--ships') || 'airships');
const only = argv.includes('--ships') ? argv[argv.indexOf('--ships') + 1].split(',') : null;
const check = argv.includes('--check');
const vendor = pathToFileURL(join(app, 'vendor/three/')).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return n(${JSON.stringify(vendor + 'three.module.js')}, c);
  if (s.startsWith('three/addons/')) return n(${JSON.stringify(vendor + 'addons/')} + s.slice(13), c);
  return n(s, c);
}`)}`);
const { SHIPS } = await import(pathToFileURL(join(app, 'ships/index.js')).href);
const S = await import(pathToFileURL(join(app, 'engine/sculpt.js')).href);
const out = join(app, 'ships/baked');
mkdirSync(out, { recursive: true });
let bad = 0;
for (const def of SHIPS) {
  if (only && !only.includes(def.id)) continue;
  for (const [name, factory] of Object.entries(def.sculpts || {})) {
    const file = join(out, `${def.id}.${name}.bin`), hash = S.sculptHash(factory);
    const fresh = existsSync(file) && (() => { try { return S.decode(new Uint8Array(readFileSync(file)).buffer).hash === hash; } catch { return false; } })();
    if (check) { if (!fresh) { console.log(`stale ${def.id}.${name}`); bad++; } else console.log(`ok    ${def.id}.${name}`); continue; }
    if (fresh && !argv.includes('--force')) { console.log(`fresh ${def.id}.${name}`); continue; }
    const t = performance.now();
    const m = S.buildSculpt(factory);
    const buf = S.encode(m);
    writeFileSync(file, new Uint8Array(buf));
    console.log(`baked ${def.id}.${name}  ${m.stats.verts} verts ${m.stats.tris} tris  ${(buf.byteLength / 1024).toFixed(0)} KB  ${(performance.now() - t).toFixed(0)} ms`);
  }
}
process.exit(bad ? 1 : 0);

#!/usr/bin/env node
// Static hygiene gate for an airship app (run before every capture/commit).
//   node check.mjs <appDir> [--skill <skillDir>]
// Fails on: off-host URLs in runtime files, raw-HTML DOM sinks, Math.random/Date.now in
// engine or ships (breaks deterministic QA), missing ship fields, and engine drift from the
// skill templates (warning only).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(process.argv[2] || 'airships');
const si = process.argv.indexOf('--skill');
const skill = si > 0 ? resolve(process.argv[si + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [], warnings = [];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'vendor' || f === 'node_modules' ? [] : walk(p)) : [p]; });
const files = walk(app).filter((f) => /\.(html|js|mjs|css)$/.test(f));
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const rel = relative(app, f);
  for (const m of src.matchAll(/https?:\/\/[^\s'"`)]+/g)) {
    const u = m[0];
    if (u.startsWith('http://www.w3.org/') || u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost') || u === 'http://x') continue;
    errors.push(`${rel}: off-host URL ${u}`);
  }
  for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write(']) if (src.includes(sink)) errors.push(`${rel}: raw HTML sink ${sink}`);
  if (/^(engine|ships)\//.test(rel) && /Math\.random\(|Date\.now\(|performance\.now\(/.test(src)) errors.push(`${rel}: non-deterministic call (use rng(seed) / sim time)`);
}
const shipsDir = join(app, 'ships');
if (existsSync(shipsDir)) {
  const index = readFileSync(join(shipsDir, 'index.js'), 'utf8');
  for (const f of readdirSync(shipsDir).filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'))) {
    const src = readFileSync(join(shipsDir, f), 'utf8');
    for (const key of ['id:', 'name:', 'reference:', 'view:', 'build(']) if (!src.includes(key)) errors.push(`ships/${f}: missing ${key}`);
    if (!index.includes(`./${f}`)) warnings.push(`ships/${f}: not listed in ships/index.js`);
    const ref = src.match(/reference:\s*(["'`])(.+?)\1/);
    if (ref && !existsSync(resolve(shipsDir, '..', ref[2]))) errors.push(`ships/${f}: reference image not found at ${ref[2]}`);
  }
}
const tplEngine = join(skill, 'templates', 'engine');
if (existsSync(tplEngine) && existsSync(join(app, 'engine'))) {
  for (const f of readdirSync(tplEngine)) {
    const a = join(app, 'engine', f);
    if (!existsSync(a)) warnings.push(`engine/${f}: missing (template has it)`);
    else if (readFileSync(a, 'utf8') !== readFileSync(join(tplEngine, f), 'utf8')) warnings.push(`engine/${f}: differs from skill template (sync one way or the other)`);
  }
}
if (!existsSync(join(app, 'vendor', 'three', 'three.module.js'))) errors.push('vendor/three/three.module.js missing (run scaffold.mjs)');
for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`FAIL  ${e}`);
console.log(errors.length ? `${errors.length} error(s)` : `ok    ${files.length} files clean`);
process.exit(errors.length ? 1 : 0);

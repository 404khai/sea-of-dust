#!/usr/bin/env node
// Scaffold an offline airship wind-tunnel app from this skill's templates.
//   node scaffold.mjs <targetDir> [--three 0.187.0] [--force]
// Copies templates/app + templates/engine, then vendors Three.js (module build + the addons the shell uses)
// into <targetDir>/vendor/three via `npm pack` (build-time network only; runtime stays offline).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tpl = resolve(here, '../templates');
const argv = process.argv.slice(2);
const target = resolve(argv.find((a) => !a.startsWith('--')) || 'airships');
const force = argv.includes('--force');
const ti = argv.indexOf('--three');
const threeVersion = ti >= 0 ? argv[ti + 1] : '0.187.0';

if (existsSync(join(target, 'main.js')) && !force) { console.error(`${target} already has main.js; pass --force to overwrite`); process.exit(1); }
mkdirSync(target, { recursive: true });
cpSync(join(tpl, 'app'), target, { recursive: true, force });
cpSync(join(tpl, 'engine'), join(target, 'engine'), { recursive: true, force });
if (existsSync(join(target, 'ships', '_template.js')) && !existsSync(join(target, 'ships', 'myship.js'))) cpSync(join(target, 'ships', '_template.js'), join(target, 'ships', 'myship.js'));

const vendor = join(target, 'vendor', 'three');
if (!existsSync(join(vendor, 'three.module.js')) || force) {
  const tmp = mkdtempSync(join(tmpdir(), 'three-'));
  execFileSync('npm', ['pack', `three@${threeVersion}`, '--silent'], { cwd: tmp, stdio: 'inherit' });
  const tgz = readdirSync(tmp).find((f) => f.endsWith('.tgz'));
  execFileSync('tar', ['xzf', tgz], { cwd: tmp });
  mkdirSync(vendor, { recursive: true });
  for (const f of ['build/three.module.js', 'build/three.core.js', 'LICENSE']) cpSync(join(tmp, 'package', f), join(vendor, f.split('/').pop()));
  const addons = {
    controls: ['OrbitControls'], geometries: ['RoundedBoxGeometry'], math: ['SimplexNoise'],
    postprocessing: ['EffectComposer', 'MaskPass', 'Pass', 'ShaderPass', 'RenderPass', 'GTAOPass', 'UnrealBloomPass', 'OutputPass'],
    shaders: ['CopyShader', 'LuminosityHighPassShader', 'OutputShader', 'GTAOShader', 'PoissonDenoiseShader'],
  };
  for (const [dir, names] of Object.entries(addons)) {
    mkdirSync(join(vendor, 'addons', dir), { recursive: true });
    for (const n of names) cpSync(join(tmp, 'package', 'examples', 'jsm', dir, `${n}.js`), join(vendor, 'addons', dir, `${n}.js`));
  }
}
console.log(`scaffolded ${target}\n  next: fill in ships/myship.js (rename it and its id), list it in ships/index.js, then\n  PORT=5317 node ${join(here, 'serve.mjs')} ${dirname(target)}   # and pass the same PORT to the gates`);

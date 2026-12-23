#!/usr/bin/env node
// Pose-sweep gate: the workshop's telemetry budgets must hold in every presentation state, not only
// with the machine standing at rest. Runs capture.mjs once per design per pose — the same headless
// harness the hero renders use, so there is one code path to trust — and fails if a budget breaks.
//
//   node mechs/tools/qa.mjs --base http://127.0.0.1:5321/mechs/ --out /tmp/mech-qa
//   node mechs/tools/qa.mjs --base ... --designs barchan,saltox --poses idle,work
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
const base = args.base ?? 'http://127.0.0.1:5321/mechs/';
const out = args.out ?? '/tmp/mech-qa';
const poses = String(args.poses ?? 'idle,patrol,work,overdrive').split(',');
const chrome = args.chrome ?? process.env.CHROME_PATH;
const BUDGET = { footSlip: 0.0006, groundErr: 0.001, pistonOverlap: 2.0, legReach: 1.0 };

// The roster comes from the registry itself, so a new design is gated the moment it is registered.
const registry = readFileSync(join(here, '..', 'designs', 'index.js'), 'utf8');
const roster = [...registry.matchAll(/from '\.\/([\w-]+)\.js'/g)].map((m) => m[1]);
const designs = args.designs && args.designs !== 'all' ? String(args.designs).split(',') : roster;
if (!designs.length) { console.error('FAIL no designs in designs/index.js'); process.exit(2); }

const jobs = [];
for (const d of designs) {
  for (const pose of poses) {
    jobs.push({ name: `${d}-${pose}`, query: `manual=1&mech=${d}&pose=${pose}&view=hero`, eval: `window.__hero('hero')`, size: [1280, 800] });
  }
}

mkdirSync(out, { recursive: true });
const jobsFile = join(out, 'jobs.json');
writeFileSync(jobsFile, JSON.stringify(jobs, null, 1));

const code = await new Promise((res) => {
  const argv = [join(here, 'capture.mjs'), '--base', base, '--out', out, '--jobs', jobsFile];
  if (chrome) argv.push('--chrome', chrome);
  spawn(process.execPath, argv, { stdio: 'inherit' }).on('close', res);
});

const reportPath = join(out, 'qa-report.json');
if (!existsSync(reportPath)) { console.error('FAIL no qa-report.json written'); process.exit(1); }
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
let bad = 0;
for (const job of report.jobs) {
  const t = job.telemetry ?? {};
  const misses = Object.entries(BUDGET).map(([k, limit]) => {
    if (t[k] == null) return `${k}=na`;
    const over = k === 'pistonOverlap' ? t[k] < limit : t[k] > limit;
    return over ? `${k}=${t[k]}` : null;
  }).filter(Boolean);
  const errs = (job.errors ?? []).length + (job.asserts ?? []).length;
  if (misses.length || errs) bad++;
  console.log(`${misses.length || errs ? 'FAIL' : 'ok  '} ${job.name.padEnd(24)} ${misses.join(' ') || 'budgets held'}${errs ? ` errors=${errs}` : ''}`);
}
console.log(`${bad ? 'FAIL' : 'ok  '} pose sweep ${jobs.length - bad}/${jobs.length} frames inside budget`);
process.exit(bad || code ? 1 : 0);

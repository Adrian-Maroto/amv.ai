#!/usr/bin/env node
/* A STAGED LOAD TEST (research F109 "a staged load test", F125 "a measured
   peak workload").

   scripts/load-1000.mjs drives simulated people through the real Worker and
   the real counter object at one size. This runs it at several sizes in turn
   and records, per stage, what held and how long AMV's own work took - so a
   change that is fine at a hundred and falls over at eight hundred shows up
   as the stage where it falls over, not as a surprise in production.

   What it measures is AMV's code: the model, mail and payments are stubs that
   answer at once, so the times are the Worker's own, not a provider's, and
   the run is one process on one machine. It says nothing about Cloudflare's
   network or a provider's capacity - docs/LOAD-STAGED.md repeats that beside
   the numbers.

   node scripts/load-staged.mjs [--stages=50,100,200,400,800] [--msgs=10] [--write] */
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runLoad } from './load-1000.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };

export async function runStages(sizes, msgs){
  const out = [];
  for (const people of sizes) {
    const t0 = Date.now();
    const R = await runLoad({ people, msgs });
    const server5xx = Object.entries(R.statuses || {}).filter(([k]) => / 5\d\d$/.test(k)).reduce((n, [, v]) => n + v, 0);
    const pick = (l) => R.ms && R.ms[l] ? { n: R.ms[l].n, p50: R.ms[l].p50, p95: R.ms[l].p95, max: R.ms[l].max } : null;
    out.push({ people, msgs, seconds: +((Date.now() - t0) / 1000).toFixed(1), checks: R.checks.length, failed: R.checks.filter(c => !c.pass).map(c => c.name),
      server5xx, deepestQueue: R.counter && R.counter.deepestQueue, message: pick('chat message'), signup: pick('signup') });
  }
  return out;
}
const f = (x) => x == null ? '-' : (Math.round(x * 10) / 10).toString();
export function table(stages){
  return '| People | Messages each | Checks held | Server errors | Message p50 / p95 / max (ms) | Sign-up p95 (ms) | Deepest queue | Run (s) |\n|---|---|---|---|---|---|---|---|\n'
    + stages.map(s => '| ' + s.people + ' | ' + s.msgs + ' | ' + (s.checks - s.failed.length) + ' of ' + s.checks + (s.failed.length ? ' (failed: ' + s.failed.join('; ') + ')' : '') + ' | ' + s.server5xx
      + ' | ' + (s.message ? f(s.message.p50) + ' / ' + f(s.message.p95) + ' / ' + f(s.message.max) : '-') + ' | ' + (s.signup ? f(s.signup.p95) : '-') + ' | ' + s.deepestQueue + ' | ' + s.seconds + ' |').join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sizes = String(arg('stages', '50,100,200,400,800')).split(',').map(Number).filter(n => n > 0);
  const msgs = +arg('msgs', '10');
  const stages = await runStages(sizes, msgs);
  console.log(table(stages));
  if (process.argv.includes('--write')) {
    writeFileSync(join(ROOT, 'docs/LOAD-STAGED.md'), '# Staged load test\n\nMeasured ' + new Date().toISOString().slice(0, 10) + ' with `node scripts/load-staged.mjs --stages=' + sizes.join(',') + ' --msgs=' + msgs + ' --write`, Node ' + process.version + '.\n\n'
      + 'Each stage is a fresh run of `scripts/load-1000.mjs` at that size: everybody signs up and signs in, sends their messages, a tenth of them make a Crew job, and the scheduler runs them. **What this measures is AMV\'s own code** - the real Worker and the real counter object in one process - with the model, mail and payments answering at once. It is not a measure of Cloudflare\'s network, a provider\'s latency or capacity, or many machines. Here every request shares one process and one CPU, so the time per message grows with the crowd; that rise is this machine queueing, and the column to read is the one that must not move - every check held and no server error.\n\n'
      + table(stages) + '\n\n**Peak measured:** ' + Math.max(...stages.filter(s => !s.failed.length && !s.server5xx).map(s => s.people), 0) + ' people at once with every check held and no server error.\n');
    console.log('wrote docs/LOAD-STAGED.md');
  }
  process.exit(stages.some(s => s.failed.length || s.server5xx) ? 1 : 0);
}

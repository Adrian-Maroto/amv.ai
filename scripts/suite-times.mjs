#!/usr/bin/env node
/* HOW LONG EACH SUITE TOOK ON GITHUB, so ten machines finish together.

     node scripts/suite-times.mjs <id of a finished tests run>

   Reads the SECONDS line each machine left in its log and writes
   tests/suite-times.json, which tests/run.mjs --part shares the suites out by.
   The times decide which machine runs a suite, never whether one runs: a suite
   that is not in the file counts as an ordinary one. Run it again when the
   slowest machine takes much longer than the rest. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function secondsIn(log) {
  const m = /\bSECONDS (\{.*\})\s*$/m.exec(log); if (!m) return null;
  return Object.fromEntries(Object.entries(JSON.parse(m[1])).filter(([n, s]) => /^(e2e|worker)\/[\w.-]+\.test\.mjs$/.test(n) && s > 0));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = process.argv[2]; if (!/^\d+$/.test(run || '')) { console.error('Which run? node scripts/suite-times.mjs <id of a finished tests run>'); process.exit(1); }
  const api = (p) => execFileSync('gh', ['api', 'repos/Adrian-Maroto/amv.ai/actions/' + p], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const jobs = JSON.parse(api('runs/' + run + '/jobs?per_page=50')).jobs.filter(j => /^suites \d+$/.test(j.name)), all = {};
  for (const j of jobs) { const got = secondsIn(api('jobs/' + j.id + '/logs')); if (!got) { console.error(j.name + ' left no times: nothing was written'); process.exit(1); } Object.assign(all, got); }
  if (jobs.length < 2) { console.error('That run was not shared out: nothing was written'); process.exit(1); }
  const names = Object.keys(all).sort();
  writeFileSync(new URL('../tests/suite-times.json', import.meta.url), '{\n' + names.map(n => JSON.stringify(n) + ': ' + all[n]).join(',\n') + '\n}\n');
  console.log(names.length + ' suites, ' + Math.round(names.reduce((a, n) => a + all[n], 0) / 60) + ' minutes of work');
}

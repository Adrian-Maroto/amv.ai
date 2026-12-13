/* LOAD IS STAGED, AND EVERY STAGE HOLDS (Dec 13; research F109 "a staged load
   test", F125 "a measured peak workload").

   scripts/load-staged.mjs runs the thousand-people load at several sizes in
   turn; docs/LOAD-STAGED.md holds the full run (50 to 800 people). Here the
   same code runs at three small stages so the gate keeps what the full run
   measured: at EVERY stage every check holds (sign-up, sign-in, exact limits,
   Crew jobs on their day), no request gets a server error, and no counter
   object has a crowd queued behind it. And the recorded report is a real one:
   a table of stages, the peak it held, and the scope it measured. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { runStages } from '../../scripts/load-staged.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

section('Three stages, each one held');
const S = await runStages([15, 30, 60], 4);
for (const s of S) {
  ok(s.failed.length === 0, s.people + ' people: every check held', s.failed);
  ok(s.server5xx === 0, s.people + ' people: no server error', s.server5xx);
  ok(s.deepestQueue <= 5, s.people + ' people: no crowd queued behind one object', s.deepestQueue);
  ok(s.message && s.message.n === s.people * s.msgs, s.people + ' people: every message was sent and timed', s.message);
}

section('The recorded run is a real one');
{
  const md = readFileSync(join(ROOT, 'docs/LOAD-STAGED.md'), 'utf8');
  const rows = [...md.matchAll(/^\| (\d+) \| \d+ \| (\d+) of (\d+)[^|]*\| (\d+) \|/gm)].map(m => ({ people: +m[1], held: +m[2], of: +m[3], errors: +m[4] }));
  ok(rows.length >= 4 && rows[rows.length - 1].people >= 800, 'at least four stages, up to 800 people', rows);
  ok(rows.every(r => r.held === r.of && r.errors === 0), 'every recorded stage held every check with no server error', rows);
  const peak = +((/\*\*Peak measured:\*\* (\d+)/.exec(md) || [])[1]);
  ok(peak === Math.max(...rows.map(r => r.people)), 'and the peak it states is the largest stage that held', peak);
  ok(/not a measure of Cloudflare's network/.test(md), 'with what it does not measure said beside the numbers');
}

if (report('load-is-staged-and-every-stage-holds') > 0) process.exitCode = 1;
done();

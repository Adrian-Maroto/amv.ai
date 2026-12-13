/* A RELEASE KEEPS ITS EVIDENCE (Dec 13; research F112 "gate output is stored
   as release evidence, with its environment").

   CI runs the gate on `main`, then scripts/release-evidence.mjs turns its log
   into a record kept with the run for 90 days. The record must say only what
   the log says:
     · a green gate: shippable, every stage with its time, the commit and the
       versions it ran on;
     · a gate that stopped: not shippable, the failed suites by name, and the
       stages it never reached listed as missing - never assumed passed;
     · a log with no SHIPPABLE line is not shippable, whatever else it shows;
   and CI must actually run it, even when the gate fails, and keep the file. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const B = join(__dir, '.build'); mkdirSync(B, { recursive: true });
const run = (log) => {
  const lp = join(B, 'gate.' + process.pid + '.log'), op = join(B, 'evidence.' + process.pid + '.json');
  writeFileSync(lp, log);
  let code = 0; try { execFileSync(process.execPath, [join(ROOT, 'scripts/release-evidence.mjs'), lp, op], { stdio: 'pipe', env: Object.assign({}, process.env, { GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '42' }) }); } catch (e) { code = e.status; }
  return { code, ev: JSON.parse(readFileSync(op, 'utf8')) };
};
const stage = (n, of, name, okay, ms) => '  \x1b[2m[' + n + '/' + of + ']\x1b[0m ' + name + '… ' + (okay ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m') + (ms != null ? ' \x1b[2m(' + ms + 'ms)\x1b[0m' : '');

section('A green gate is recorded as shippable, stage by stage, with where it ran');
{
  const { code, ev } = run([stage(1, 3, 'Syntax', true, 150), stage(2, 3, 'All test suites', true, 1400000), stage(3, 3, 'Deploy preflight', true, 170), '\x1b[32m✓ SHIPPABLE\x1b[0m - all checks passed in 1401.2s.'].join('\n'));
  ok(code === 0 && ev.gate.shippable === true && ev.gate.seconds === 1401.2, 'shippable, with its time', ev.gate);
  ok(ev.gate.stages.map(s => s.name + ':' + s.ok + ':' + s.ms).join('|') === 'Syntax:true:150|All test suites:true:1400000|Deploy preflight:true:170', 'every stage, word for word, with its time', ev.gate.stages);
  ok(ev.commit === 'abc123' && ev.run && ev.run.id === '42' && /^v\d+/.test(ev.environment.node) && ev.environment.playwright && ev.suites.e2e > 100 && ev.suites.worker > 100, 'the commit, the run, the versions and how many suites there were', { commit: ev.commit, run: ev.run, env: ev.environment, suites: ev.suites });
}

section('A gate that stopped says where, and what it never reached');
{
  const { code, ev } = run([stage(1, 3, 'Syntax', true, 150), stage(2, 3, 'All test suites', false), '━━━ e2e/a-thing-broke.test.mjs ━━━', '  ✗ it broke', '✗ NOT shippable - fix the above'].join('\n'));
  ok(code === 1 && ev.gate.shippable === false, 'not shippable, and the script says so in its exit code', { code, ship: ev.gate.shippable });
  ok(JSON.stringify(ev.gate.failedSuites) === '["e2e/a-thing-broke.test.mjs"]', 'the failed suite, by name', ev.gate.failedSuites);
  ok(ev.gate.stages[2].missing === true && ev.gate.stages[2].ok === false, 'the stage it never reached is missing, not passed', ev.gate.stages[2]);
}

section('No SHIPPABLE line, no shippable record');
{
  const { ev } = run([stage(1, 2, 'Syntax', true, 1), stage(2, 2, 'Deploy preflight', true, 1)].join('\n'));
  ok(ev.gate.shippable === false, 'every stage green but no verdict line is still not shippable', ev.gate);
}

section('CI runs it after the gate, even a failed one, and keeps the file');
{
  const wf = readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  ok(/set -o pipefail\s+npm run check 2>&1 \| tee gate\.log/.test(wf), 'the gate log is captured without hiding the gate’s own failure');
  ok(/name: Release evidence\s+if: always\(\)\s+run: node scripts\/release-evidence\.mjs gate\.log release-evidence\.json/.test(wf), 'the record is written whether the gate passed or not');
  ok(/actions\/upload-artifact@[0-9a-f]{40}\s+# v[\d.]+\s+if: always\(\)[\s\S]*?release-evidence\.json[\s\S]*?retention-days: 90/.test(wf), 'and kept with the run for 90 days, by an action pinned to a commit');
}

if (report('a-release-keeps-its-evidence') > 0) process.exitCode = 1;
done();

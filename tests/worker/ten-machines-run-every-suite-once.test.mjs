/* TEN MACHINES RUN EVERY SUITE ONCE (Dec 22).

   The full set took thirty-six minutes on one runner and every push waited for
   it. CI shares it out over ten (.github/workflows/test.yml), and the gate then
   asks the records the ten left behind whether every suite passed. A split like
   that has one dangerous failure: a suite in no part, skipped for ever in green.
   So the parts are held to add up, and the gate to refuse everything short of
   "each suite here, once, passed, on this very tree". */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'fs';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { tmpdir } from 'os';
import { ok, section, report, done } from '../lib/assert.mjs';
import { secondsIn } from '../../scripts/suite-times.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNNER = join(ROOT, 'tests', 'run.mjs');
const list = (...a) => execFileSync('node', [RUNNER, '--list', ...a], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
const wf = readFileSync(join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8');

section('Ten parts are everything, each suite in one of them');
{
  const all = list(), parts = Array.from({ length: 10 }, (_, i) => list('--part=' + (i + 1) + '/10'));
  const got = parts.flat();
  const disk = ['e2e', 'worker'].flatMap(d => readdirSync(join(ROOT, 'tests', d)).filter(f => f.endsWith('.test.mjs')).map(f => d + '/' + f));
  ok(got.length === all.length && new Set(got).size === got.length, 'as many as there are, none twice', [got.length, all.length]);
  ok(disk.every(n => got.includes(n)) && got.every(n => disk.includes(n)), 'and exactly the suites in tests/', disk.filter(n => !got.includes(n)));
  const n = parts.map(p => p.length); ok(Math.min(...n) > 0, 'no part is empty', n);
  const bad = ['0/10', '11/10', '3', 'x/y'].filter(p => spawnSync('node', [RUNNER, '--list', '--part=' + p], { cwd: ROOT }).status === 0);
  ok(bad.length === 0, 'a part that cannot be is refused, not taken for everything', bad);
}

section('The gate believes only a full set of records from this tree');
{
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const F = 'a-release-', names = list(F); ok(names.length >= 1, 'a few suites to ask about', names);
  const ask = (records) => {
    const dir = mkdtempSync(join(tmpdir(), 'proved-'));
    records.forEach((r, i) => { mkdirSync(join(dir, 'suites-' + i)); writeFileSync(join(dir, 'suites-' + i, 'r.json'), JSON.stringify(r)); });
    const r = spawnSync('node', [RUNNER, F], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, AMV_SUITES_PROVED: dir } });
    rmSync(dir, { recursive: true, force: true }); return { code: r.status, out: r.stdout + r.stderr };
  };
  const good = names.map(name => ({ name, code: 0, secs: 1 })), one = { tree, part: 1, of: 2, suites: good }, two = { tree, part: 2, of: 2, suites: [] };
  const yes = ask([one, two]);
  ok(yes.code === 0 && /All \d+ suites passed/.test(yes.out), 'all there, all passed: it says so in the words the gate reads', yes.out.slice(-200));
  const no = (what, recs, re) => { const r = ask(recs); ok(r.code !== 0 && re.test(r.out) && !/All \d+ suites passed/.test(r.out), what, r.out.slice(-240)); };
  no('a suite in nobody’s record fails, by name', [{ ...one, suites: good.slice(1) }, two], new RegExp('✗ ' + names[0].replace(/[.]/g, '\\.')));
  no('one that failed fails, with what it printed', [{ ...one, suites: [{ ...good[0], code: 1, out: 'the reason it gave' }, ...good.slice(1)] }, two], /the reason it gave[\s\S]*✗/);
  no('a part that never reported', [one], /part 2 never reported/);
  no('a part reported twice', [one, one, two], /reported twice/);
  no('a suite in two parts', [one, { ...two, suites: good.slice(0, 1) }], /is in two parts/);
  no('a record made from another tree', [{ ...one, tree: 'f'.repeat(40) }, two], /another tree/);
  no('and no records at all', [], /never reported/);
}

section('No suite leans on a file another one writes');
{
  /* One imported a copy of the server that another suite had written, and passed for a month because one
     machine ran both; and four pairs wrote different copies under one name, where the second could
     overwrite the first between its writing and its reading. On ten machines the first of those fails
     every time and the second now and then. */
  const by = new Map(), dir = join(ROOT, 'tests', 'worker');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.test.mjs') && !f.startsWith('ten-machines'))) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/([\w-]+)\.harness\.mjs/g)) by.set(m[1], (by.get(m[1]) || new Set()).add(f));
  const shared = [...by].filter(([, s]) => s.size > 1).map(([n, s]) => n + ': ' + [...s].join(', ')); ok(by.size > 300 && !shared.length, 'each server copy belongs to one suite (' + by.size + ')', shared);
}

section('How long each took is on record, for the next share-out');
{
  /* Read from records, which starts nothing: the runner lets one run go at a time, and this is inside one. */
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).trim(), names = list('a-release-');
  const dir = mkdtempSync(join(tmpdir(), 'secs-')), out = mkdtempSync(join(tmpdir(), 'secs-out-')); writeFileSync(join(dir, 'r.json'), JSON.stringify({ tree, part: 1, of: 1, suites: names.map((name, i) => ({ name, code: 0, secs: 2.5 + i })) }));
  const r = spawnSync('node', [RUNNER, 'a-release-', '--record=' + join(out, 'again.json')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, AMV_SUITES_PROVED: dir } });
  for (const d of [dir, out]) rmSync(d, { recursive: true, force: true }); const got = secondsIn(r.stdout) || {};
  ok(r.status === 0 && names.length > 0 && names.every((n, i) => got[n] === 2.5 + i), 'each suite, with its seconds, in the log', { code: r.status, got, said: r.stderr.slice(-200) });
  ok(secondsIn('nothing here') === null && !Object.keys(secondsIn('SECONDS {"../x":3,"worker/a.test.mjs":0}')).length, 'and what is not a suite’s time is not taken for one');
}

section('CI does what this rests on');
{
  const m = /part: \[([^\]]+)\]/.exec(wf), parts = m ? m[1].split(',').map(x => x.trim().replace(/'/g, '')) : [];
  const of = (/--part=\$\{\{ matrix\.part \}\}\/(\d+) --record=/.exec(wf) || [])[1];
  ok(of && parts.filter(p => /^\d+$/.test(p)).join() === Array.from({ length: +of }, (_, i) => i + 1).join(), 'one machine for every part it splits into', { parts, of });
  ok(parts.includes('coverage') && /if: matrix\.part == 'coverage'\s+run: node scripts\/coverage\.mjs --enforce/.test(wf), 'and one for the coverage floors, enforced', parts);
  ok(/\n  test:\n\s+needs: suites\n/.test(wf) && /AMV_SUITES_PROVED: \$\{\{ runner\.temp \}\}\/proved\s+run: \|\s+set -o pipefail\s+npm run check/.test(wf), 'the gate waits for them and runs whole, reading their records');
  const code = wf.replace(/^\s*#.*$/gm, '');
  ok(!/continue-on-error|AMV_TEST_RETRY_ALONE|\|\| true\s*$/m.test(code.replace(/apparmor_restrict_unprivileged_userns=0 \|\| true|release-evidence\.json \|\| true/g, '')), 'nothing is retried or forgiven');
}

if (report('ten-machines-run-every-suite-once') > 0) process.exitCode = 1;
done();

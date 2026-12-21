#!/usr/bin/env node
/* COVERAGE OF THE WORKER, MEASURED BY V8 - NO DEPENDENCY.

   `node scripts/coverage.mjs` runs every Worker suite (tests/worker) with
   Node's own coverage switched on (NODE_V8_COVERAGE), then maps what V8
   recorded back onto src/worker/*.js and writes docs/COVERAGE.md.

   It can map exactly because of how the Worker is built: amv-backend.js is
   the src/worker files concatenated with nothing between them (build.mjs),
   and every suite runs either that file or a copy of it with an `export`
   line appended (tests/worker/.build/*.harness.mjs). Either way the first
   amv-backend.js-length bytes of the script ARE amv-backend.js, so an offset
   V8 reports is an offset into it, and from there into one source file.

   What it reports, per source file and for the whole Worker:
     - functions: how many top-level functions any suite called at all;
     - code: the share of bytes inside blocks that ran (V8's block coverage -
       an `if` whose branch never ran is a block that did not run, so this is
       branch coverage measured in bytes rather than counted in branches).
   And, for the areas an outside audit named - sign-in, money, permissions,
   the action protocol, SCIM, webhooks, spending, sessions - every function
   no suite ever called, by name, because that list is the work.

   It is a report first: the list of never-called functions in the trust
   areas is what to act on. With --enforce it is also a ratchet (Nov 3 audit
   TEST-004), run by CI: the whole-Worker figure hid Postgres modules at
   24-38%, so the floors are PER FILE, in docs/coverage-floors.json -
     - every function in a trust area stays called by some suite: a new one
       arrives with its test, or the run fails naming it;
     - no file's code coverage falls below its floor.
   A floor is today's figure less two points, rounded down, so noise does not
   fail a run but a removed test does. It only moves up: --update-floors
   raises each floor to what was measured and never lowers one. A new file
   gets a floor the first time floors are updated; until then it is named.

   Options: --jobs=N (default 4), --only=<substring> to run a subset,
   --show=<file> to list the lines of one source file no suite reached,
   --enforce, --update-floors. */
import { spawn } from 'child_process';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const JOBS = Math.max(1, Number(arg('jobs', 4)) || 4);
const ONLY = arg('only', '');
const COV = join(ROOT, 'tests', 'worker', '.build', 'v8cov');
rmSync(COV, { recursive: true, force: true }); mkdirSync(COV, { recursive: true });

const SRC_DIR = join(ROOT, 'src', 'worker');
const files = readdirSync(SRC_DIR).filter(f => f.endsWith('.js')).sort();
const texts = files.map(f => readFileSync(join(SRC_DIR, f), 'utf8'));
const backend = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
if (texts.join('') !== backend) { console.error('amv-backend.js is not the concatenation of src/worker - run node build.mjs first'); process.exit(2); }
const N = backend.length;
/* Where each source file starts in the bundle. JS strings are UTF-16, and so
   are V8's coverage offsets, so the two agree without any byte conversion. */
const starts = []; { let o = 0; for (const t of texts) { starts.push(o); o += t.length; } }
const fileAt = (off) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo; };

const suites = readdirSync(join(ROOT, 'tests', 'worker')).filter(f => f.endsWith('.test.mjs') && f.includes(ONLY)).sort();
console.error('running ' + suites.length + ' worker suites with coverage, ' + JOBS + ' at a time…');
/* A MEASUREMENT OF A FILE THAT MOVED IS NOT A MEASUREMENT (Dec 21). Two runs on
   Dec 19 were made in a folder where the Worker was being edited and rebuilt.
   V8 reports offsets, so every suite after a rebuild marked the wrong code, and
   the marks of two different layouts laid over each other covered nearly
   everything: Telegram's module read as 100% where every other run reads 75.7%.
   Thirty-six floors were raised from those figures, no honest run could reach
   them, and the server did not deploy for days. So the Worker is compared after
   every suite, and a run it changed under stops there and writes nothing. */
const unchanged = () => {
  let now = ''; try { now = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8'); } catch (e) { now = ''; }
  if (now === backend) return;
  console.error('\namv-backend.js changed while it was being measured, so these figures would be wrong. Nothing was written. Run this again in a folder nobody is editing.');
  process.exit(2);
};
const failed = [];
const runOne = (s) => new Promise((resolve) => {
  const p = spawn(process.execPath, [join('tests', 'worker', s)], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, NODE_V8_COVERAGE: COV } });
  const kill = setTimeout(() => p.kill('SIGKILL'), 600000);
  p.on('exit', (code) => { clearTimeout(kill); resolve(code); });
});
let doneN = 0;
const count = (s, code) => { if (code) failed.push(s); doneN++; process.stderr.write('\r[' + doneN + '/' + suites.length + ']'); unchanged(); };
/* A suite marked @exclusive breaks the repository's own files on purpose and
   puts them back, so it runs with nothing beside it - as in tests/run.mjs. This
   script used to ignore the marker, and the suites next to check.test.mjs were
   loading a Worker with a deliberate error in it. */
const alone = suites.filter(s => /@exclusive\b/.test(readFileSync(join(ROOT, 'tests', 'worker', s), 'utf8').slice(0, 4000)));
for (const s of alone) count(s, await runOne(s));
const pool = suites.filter(s => !alone.includes(s));
let next = 0;
await Promise.all(Array.from({ length: Math.min(JOBS, pool.length) }, async () => { while (next < pool.length) { const s = pool[next++]; count(s, await runOne(s)); } }));
console.error('');
/* A suite that failed in the pool runs once more with the machine to itself,
   as the gate's AMV_TEST_RETRY_ALONE does: several suites write helper files
   and bind ports, and four that sort next to each other collided when they
   started together - which read as their code never having run. */
const retried = failed.splice(0);
for (const s of retried) if (await runOne(s)) failed.push(s);
unchanged();
if (retried.length) console.error('re-ran ' + retried.length + ' alone; ' + failed.length + ' still failing' + (failed.length ? ': ' + failed.join(', ') : ''));

/* covered[i] = 1 if byte i of the bundle was inside a block that ran in any
   suite; seen[i] = 1 if any suite loaded it at all. called: function start
   offsets with a count above zero anywhere. */
const covered = new Uint8Array(N), seen = new Uint8Array(N);
const calledAt = new Set();
const ours = (url) => /\/amv-backend\.js(\?|$)/.test(url) || /\/tests\/worker\/\.build\/[^/]+\.harness\.mjs(\?|$)/.test(url);
/* NOT EVERY COPY IS THE BUNDLE PLUS A LINE (Dec 19). Some suites put a
   line INTO their copy - queued-work-survives-a-key-rotation hooks the run
   function - and every offset after it then pointed at the wrong source, so
   _qUnreadable read as never called while that suite called it, and a
   function nothing calls could as easily have read as called. Each copy is
   read from disk: one inserted run is found and offsets past it are moved
   back; a copy that differs any other way is left out and named. */
const mapCache = new Map(), unmapped = new Set();
function mapperFor(url){
  const path = String(url).replace(/^file:\/\//, '').replace(/[?#].*$/, '');
  if (mapCache.has(path)) return mapCache.get(path);
  let text = ''; try { text = readFileSync(decodeURIComponent(path), 'utf8'); } catch (e) { text = ''; }
  let m = null;
  if (!text || /\/amv-backend\.js$/.test(path) || text.startsWith(backend)) m = (o) => o;
  else {
    /* Walk both: equal runs map one to one; at a difference, find where the
       bundle picks up again (the next 200 characters of it, within 20,000
       characters of the copy) and carry on. Text the suite put in or
       replaced maps to nothing. */
    const segs = []; let i = 0, j = 0, ok = true;   /* i in the copy, j in the bundle */
    while (j < N) {
      let k = 0; while (j + k < N && i + k < text.length && text.charCodeAt(i + k) === backend.charCodeAt(j + k)) k++;
      if (k) { segs.push([i, j, k]); i += k; j += k; }
      if (j >= N) break;
      let found = -1, jj = j;
      for (; jj < Math.min(N, j + 20000) && found < 0; jj += 50) { const probe = backend.slice(jj, jj + 200); if (probe.length < 50) break; const at2 = text.indexOf(probe, i); if (at2 >= 0 && at2 - i < 20000) found = at2; }
      if (found < 0) { ok = false; break; }
      jj -= 50;
      /* Step back to the exact first character where they agree again. */
      while (jj > j && found > i && text.charCodeAt(found - 1) === backend.charCodeAt(jj - 1)) { found--; jj--; }
      i = found; j = jj;
    }
    if (ok && segs.length < 200) m = (o) => { for (const [a, b, k] of segs) if (o >= a && o <= a + k) return b + (o - a); return -1; };
  }
  if (!m) unmapped.add(path.split('/').pop());
  mapCache.set(path, m);
  return m;
}
for (const f of readdirSync(COV)) {
  let data; try { data = JSON.parse(readFileSync(join(COV, f), 'utf8')); } catch (e) { continue; }
  for (const sc of (data.result || [])) {
    if (!ours(String(sc.url || ''))) continue;
    const at = mapperFor(sc.url); if (!at) continue;
    const local = new Int8Array(N).fill(-1);
    for (const fn of (sc.functions || [])) {
      const r0 = (fn.ranges || [])[0];
      if (r0 && r0.count > 0) { const s0 = at(r0.startOffset); if (s0 >= 0 && s0 < N) calledAt.add(s0); }
      /* Ranges come outermost first; an inner block overrides its parent. */
      for (const r of (fn.ranges || [])) {
        const a0 = at(r.startOffset), b0 = at(r.endOffset);
        if (a0 < 0 || b0 < 0) continue;
        const a = Math.max(0, a0), b = Math.min(N, b0);
        if (a >= b) continue;
        local.fill(r.count > 0 ? 1 : 0, a, b);
      }
    }
    for (let i = 0; i < N; i++) if (local[i] >= 0) { seen[i] = 1; if (local[i] === 1) covered[i] = 1; }
  }
}

/* --show=<file>: the lines of one source file that no suite reached, so raising
   a figure is reading a list, not guessing. */
const SHOW = arg('show', '');
if (SHOW) {
  const i = files.findIndex(f => f.includes(SHOW));
  if (i < 0) console.error('no source file matches ' + SHOW);
  else {
    let at = starts[i], from = 0;
    const rows = texts[i].split('\n').map((line, k) => { const o = at; at += line.length + 1; let miss = 0, code = 0;
      for (let c = 0; c < line.length; c++) { if (/\s/.test(line[c]) || !seen[o + c]) continue; code++; if (!covered[o + c]) miss++; }
      return { n: k + 1, line, miss, code }; });
    console.log('\n' + files[i] + ': lines no suite reached');
    for (const r of rows) { if (!r.miss) { from = 0; continue; } if (!from) console.log('  --'); from = 1; console.log('  ' + String(r.n).padStart(4) + (r.miss < r.code ? ' ~ ' : '   ') + r.line.slice(0, 170)); }
  }
}

/* Top-level functions per source file, by declaration. */
const FN = /^(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_$]+)\s*\(/gm;
const perFile = files.map((f, i) => {
  const t = texts[i], base = starts[i], fns = [];
  let m; FN.lastIndex = 0;
  while ((m = FN.exec(t))) fns.push({ name: m[1], at: base + m.index });
  /* A function's own V8 range starts at `function` (or `async`), which is
     where the declaration matched. */
  let cov = 0, tot = 0;
  for (let o = base; o < base + t.length; o++) { if (!seen[o]) continue; const c = backend.charCodeAt(o); if (c === 32 || c === 10 || c === 9 || c === 13) continue; tot++; if (covered[o]) cov++; }
  const never = fns.filter(x => !calledAt.has(x.at)).map(x => x.name);
  return { file: f, fns: fns.length, called: fns.length - never.length, never, cov, tot };
});
const sum = perFile.reduce((a, x) => ({ fns: a.fns + x.fns, called: a.called + x.called, cov: a.cov + x.cov, tot: a.tot + x.tot }), { fns: 0, called: 0, cov: 0, tot: 0 });
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-';

/* The areas the audit named, by the source files that implement them. */
const TRUST = [
  ['Sign-in, passkeys, two-step, sessions', /^(30|31|41|73|28)-/],
  ['Company sign-in and SCIM', /^(11|71)-/],
  ['Teams and permissions', /^(32|33)-/],
  ['Money: subscriptions, payments, credit, payouts, marketplace', /^(22|44|47|50|53|54)-/],
  ['Spending limits and usage', /^(07|35|36)-/],
  ['Action protocol (writes on connected accounts)', /^09a-/],
  ['Webhooks and event triggers', /^(70|13)-/],
];
let md = '# Worker coverage\n\nMeasured by `node scripts/coverage.mjs` - V8\'s own block coverage over every\nWorker suite (tests/worker), mapped back onto `src/worker/`. Generated on\n' + new Date().toISOString().slice(0, 10) + ' from ' + suites.length + ' suites' + (failed.length ? ' (' + failed.length + ' exited non-zero: ' + failed.join(', ') + ')' : '') + '.\n\n'
  + '"Functions" is how many top-level functions any suite called at all. "Code" is the share of\ncode inside blocks that ran - an `if` whose branch never ran is a block that did not run, so\nthis is branch coverage in bytes. Browser suites (tests/e2e) are not counted here: they drive\nthe Worker too, so these numbers are a floor.\n\n'
  + '**Whole Worker:** functions ' + sum.called + '/' + sum.fns + ' (' + pct(sum.called, sum.fns) + '), code ' + pct(sum.cov, sum.tot) + '.\n\n'
  + '## The trust areas\n\nEvery function in these areas that no Worker suite ever calls, by name. This list is the work.\n\n';
for (const [title, re] of TRUST) {
  const rows = perFile.filter(x => re.test(x.file));
  const a = rows.reduce((s, x) => ({ fns: s.fns + x.fns, called: s.called + x.called, cov: s.cov + x.cov, tot: s.tot + x.tot }), { fns: 0, called: 0, cov: 0, tot: 0 });
  md += '### ' + title + '\n\nFunctions ' + a.called + '/' + a.fns + ' (' + pct(a.called, a.fns) + '), code ' + pct(a.cov, a.tot) + '.\n\n';
  for (const x of rows) if (x.never.length) md += '- `' + x.file + '`: ' + x.never.map(n => '`' + n + '`').join(', ') + '\n';
  md += '\n';
}
md += '## Every file\n\n| File | Functions called | Code |\n|---|---|---|\n'
  + perFile.map(x => '| `' + x.file + '` | ' + x.called + '/' + x.fns + ' | ' + pct(x.cov, x.tot) + ' |').join('\n') + '\n'
  /* Outside the trust areas too: a function no suite calls is either dead or
     untested, and either is worth knowing by name. */
  + '\n## Never called, outside the trust areas\n\n'
  + (perFile.filter(x => x.never.length && !TRUST.some(([, re]) => re.test(x.file))).map(x => '- `' + x.file + '`: ' + x.never.map(n => '`' + n + '`').join(', ')).join('\n') || 'None.') + '\n';
mkdirSync(join(ROOT, 'docs'), { recursive: true });
if (unmapped.size) md = md.replace('\n\n', '\n\nLeft out, because their copy of the Worker differs from it too much to be mapped back exactly: ' + [...unmapped].sort().join(', ') + '.\n\n');
writeFileSync(join(ROOT, 'docs', 'COVERAGE.md'), md);
rmSync(COV, { recursive: true, force: true });
/* The ratchet. */
const FLOORS = join(ROOT, 'docs', 'coverage-floors.json');
const want = process.argv.includes('--enforce'), raise = process.argv.includes('--update-floors');
if (want || raise) {
  if (process.argv.some(a => a.startsWith('--only='))) { console.error('--enforce and --update-floors need every suite; drop --only'); process.exit(2); }
  const floors = existsSync(FLOORS) ? JSON.parse(readFileSync(FLOORS, 'utf8')) : { about: '', files: {} };
  floors.about = 'Per-file floors for Worker code coverage, enforced by node scripts/coverage.mjs --enforce in CI. A floor only rises (--update-floors). Every function in a trust area (sign-in, SCIM, teams, money, spending, the action protocol, webhooks) must stay called by some suite.';
  /* A floor is a promise about a whole run, so none is raised from a run that
     failed: a suite that stopped early measured less than there is. The one
     exception fails for exactly what this writes - a new file with no floor. */
  const broke = failed.filter(f => f !== 'every-worker-file-has-a-coverage-floor.test.mjs');
  if (raise && broke.length) { console.error('Floors not written: ' + broke.length + ' suite(s) failed, so this run is not a measurement: ' + broke.join(', ')); process.exit(1); }
  const problems = [];
  if (failed.length) problems.push(failed.length + ' suite(s) exited non-zero, so the figures are not a measurement: ' + failed.join(', '));
  for (const [title, re] of TRUST) for (const x of perFile.filter(r => re.test(r.file)))
    if (x.never.length) problems.push(title + ': ' + x.file + ' has functions no suite calls: ' + x.never.join(', '));
  for (const x of perFile) {
    const got = x.tot ? 100 * x.cov / x.tot : 100;
    const floor = floors.files[x.file];
    if (raise) { const f = Math.max(0, Math.floor(got - 2)); if (floor === undefined || f > floor) floors.files[x.file] = f; continue; }
    if (floor === undefined) problems.push(x.file + ' has no coverage floor yet (measured ' + got.toFixed(1) + '%): run --update-floors and commit docs/coverage-floors.json');
    else if (got < floor) problems.push(x.file + ': code coverage ' + got.toFixed(1) + '% is under its floor of ' + floor + '%');
  }
  for (const f of Object.keys(floors.files)) if (!perFile.some(x => x.file === f)) { if (raise) delete floors.files[f]; else problems.push('docs/coverage-floors.json names ' + f + ', which is not a Worker source file any more'); }
  if (raise) { floors.files = Object.fromEntries(Object.entries(floors.files).sort()); writeFileSync(FLOORS, JSON.stringify(floors, null, 1) + '\n'); console.log('floors written for ' + Object.keys(floors.files).length + ' files'); }
  if (want && problems.length) { console.error('Coverage is below what this repository holds itself to:\n  - ' + problems.join('\n  - ')); process.exitCode = 1; }
  else if (want) console.log('every file is at or above its floor, and every trust-area function is called');
}
console.log('functions ' + sum.called + '/' + sum.fns + ' (' + pct(sum.called, sum.fns) + '), code ' + pct(sum.cov, sum.tot) + ' - docs/COVERAGE.md written' + (unmapped.size ? '; ' + unmapped.size + ' copies left out (named in the report)' : '') + (failed.length ? '; ' + failed.length + ' suites exited non-zero' : ''));

#!/usr/bin/env node
/* Runs every test suite and exits non-zero if anything fails.
   Usage:
     node tests/run.mjs            # everything
     node tests/run.mjs security   # only suites matching "security"
     node tests/run.mjs --part=2/10 --record=out.json
                                   # one tenth of everything, and what each suite said
     AMV_SUITES_PROVED=<folder> node tests/run.mjs
                                   # run nothing: everything must be in those records, passed
*/
import { spawn, execFileSync } from 'child_process';
import { cpus } from 'os';
import { readdirSync, existsSync, readFileSync, writeFileSync, unlinkSync, rmSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { say, sayLine } from './lib/say.mjs';
const sayErr = (t) => sayLine(t, 2);

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..');
/* Flags are not filters. `process.argv[2]` used to be taken verbatim, so
   `run.mjs --list` filtered for suites named "--list", matched none, and
   exited 1 - a filter that is really a typo should not look like an empty
   suite. */
const argv = process.argv.slice(2);
const flags = argv.filter(a => a.startsWith('--'));
const filter = argv.find(a => !a.startsWith('--')) || '';

if (!existsSync(join(ROOT, 'index.html'))) {
  sayErr('\x1b[31mindex.html not found. Run `node build.mjs` first.\x1b[0m');
  process.exit(1);
}

/* ONE RUN AT A TIME, BECAUSE THE SUITES OWN REAL PORTS.

   Every suite that boots the app serves it over HTTP, and the bootLive ones
   need a port they can name in advance: the Worker validates redirects and
   builds success_url against APP_URL, so the origin the browser is on has to
   be the origin the server was told about. That is why each of those suites
   carries its own number rather than asking the kernel for a free one.

   It works, exactly once. Start a second run while the first is going and the
   two collide on the same ports, and the second dies with EADDRINUSE - which
   is reported as suites failing, so a green product reads as a red gate. That
   is not hypothetical: it is what turned an overnight run red, and the hour
   after it went into deciding whether the product had broken.

   So the gate takes a lock. A second run says what is happening and stops,
   rather than half-running and blaming the code. Running a single suite
   directly is untouched - that is the iteration loop and it takes no lock. */
const LOCK = join(ROOT, '.test-run.lock');
function lockHeldBy() {
  try {
    const pid = parseInt(readFileSync(LOCK, 'utf8').trim(), 10);
    if (!pid) return 0;
    try { process.kill(pid, 0); return pid; }   // signal 0: does it exist?
    catch (e) { return 0; }                     // stale - the writer is gone
  } catch (e) { return 0; }
}
/* --list only ENUMERATES. It binds no port and starts no browser, and suites
   spawn it to check the runner's own selection logic - from inside a run that
   is holding this lock. Locking it made the runner refuse itself, which read
   as "a substring filter selects nothing". Same reasoning as check.mjs and
   --fast: lock the thing that owns the ports, not the thing that lists. */
/* Nor the answer read out of ten machines' records: it starts nothing. */
const PROVED = process.env.AMV_SUITES_PROVED || '';
const NEEDS_LOCK = !flags.includes('--list') && !PROVED;
const held = NEEDS_LOCK ? lockHeldBy() : 0;
if (held) {
  sayErr('\x1b[31mAnother test run is already going (pid ' + held + ').\x1b[0m');
  sayErr('Two runs bind the same ports and the second one loses, so this stops here.');
  sayErr('Wait for it to finish, or stop it, then run again.');
  process.exit(1);
}
if (NEEDS_LOCK) { try { writeFileSync(LOCK, String(process.pid)); } catch (e) {} }
const dropLock = () => { try { if (lockHeldBy() === process.pid) unlinkSync(LOCK); } catch (e) {} };

/* LAST RUN'S SERVER COPIES GO BEFORE THIS ONE STARTS (Nov 25).

   Each Worker suite writes its own copy of amv-backend.js (~3MB) into a
   `.build` folder to import it, many under a name unique to that run. Nothing
   removed them: 6,183 had piled up to 19GB, and the gate's file walk read
   every one - one fast stage went from one second to nine and a half minutes.
   They are only ever written immediately before they are imported, so with
   the lock held (no other run is using them) they can all go. */
if (NEEDS_LOCK) {
  for (const d of [join(__dir, 'worker', '.build'), join(__dir, 'audit', '.build')]) {
    try { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); } catch (e) {}
  }
}
process.on('exit', dropLock);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => { dropLock(); process.exit(130); });
}

/* AMV-057: A DIRECTORY NAME IS NOT A FILENAME.

   The filter was a substring match on the FILENAME, so `npm run test:worker`
   selected files whose name contained "worker" - which is one file out of the
   two hundred-odd in tests/worker. Anybody running the shortcut before
   pushing believed they had run the Worker suite and had run 0.7% of it.

   `npm run check` was never affected: it calls this with no filter and runs
   everything. So the release gate was honest while the convenience script was
   not, which is the more dangerous way round - the lie is in the thing people
   reach for when they are in a hurry.

   A bare `e2e` or `worker` now means that DIRECTORY. Anything else is still a
   filename substring, so `node tests/run.mjs market` keeps working. */
const DIRS = ['e2e', 'worker'];
const dirFilter = DIRS.includes(filter) ? filter : '';
const nameFilter = dirFilter ? '' : filter;

const suites = [];
for (const dir of DIRS) {
  if (dirFilter && dir !== dirFilter) continue;
  const p = join(__dir, dir);
  if (!existsSync(p)) continue;
  for (const f of readdirSync(p)) {
    if (f.endsWith('.test.mjs') && f.includes(nameFilter)) {
      suites.push({ name: `${dir}/${f}`, path: join(p, f) });
    }
  }
}

if (!suites.length) {
  sayErr(`No suites matched "${filter}"`);
  process.exit(1);
}

/* ── SUITES THAT CANNOT SHARE THE MACHINE ──────────────────────────────────

   Two suites mutate the repository they live in: check.test.mjs writes a
   syntax error into app.js and a bad export into amv-backend.js to prove the
   gate catches them, and preflight.test.mjs rewrites wrangler.toml. Both
   restore afterwards, and both are correct on their own.

   Run alongside anything else they are a hazard, and it is not subtle: four
   suites failed with "Export '__definitelyNotDefined__' is not defined"
   because they happened to read amv-backend.js during the fraction of a second
   check.test.mjs had it corrupted. The failures name a symbol from another
   test, which is a confusing enough report to be worth never producing again.

   The honest description of these two is that they need the tree to
   themselves, so that is what the marker says. They run first, one at a time
   and with nothing else in flight, and the pool starts once they are done.
   Printing is by index either way, so the transcript is unchanged.

   A suite that MEASURES TIME is the other kind. Beside three other browsers it
   times the machine: typing in Crew's search read 0 to 147 ms for weeks, then a
   share-out put it next to a suite that lays out every size of the plan page,
   and the same page read 205, 231 and 267 against a limit of 250 (Dec 23,
   LESSONS 795). the-shortcut-runs-what-it-says-it-runs refuses one unmarked.

   The marker is read from the file rather than kept in a list here, because a
   list in this file is a thing somebody adding a third such suite would not
   know to update. */
const EXCLUSIVE = /@exclusive\b/;
for (const s of suites) {
  try { s.exclusive = EXCLUSIVE.test(readFileSync(s.path, 'utf8').slice(0, 4000)); }
  /* Not swallowed silently. A file that cannot be read here is a suite whose
     isolation nobody decided, and treating that as "shares the machine" without
     saying so is how the tree gets corrupted by a test again. */
  catch (e) { s.exclusive = false; sayErr(`could not read ${s.name} to check isolation: ${e.message}`); }
}

/* ── ONE MACHINE'S SHARE (Dec 22) ───────────────────────────────────────────

   The whole set took half an hour on one runner, and an hour on a small
   machine somebody is also working on, and every push waited for it. Nothing in
   it needs one machine: each suite is its own process, server and browser. So CI
   gives each of ten machines a tenth (.github/workflows/test.yml), and the gate
   then checks that the tenths add up to everything (AMV_SUITES_PROVED, below).

   Every suite is in exactly one part, decided by nothing but the list of suites
   and tests/suite-times.json: longest first, each to the part with the least to
   do so far. A suite with no time on record counts as an ordinary one, and one
   that runs alone counts as the four that wait for it - the times only decide who
   runs it, never whether. */
function shareOut(list, of, times) {
  const load = Array.from({ length: of }, () => 0), parts = Array.from({ length: of }, () => []);
  const alone = new Set(list.filter(s => s.exclusive).map(s => s.name)), names = list.map(s => s.name);
  const secs = (n) => (+times[n] || 8) * (alone.has(n) ? 4 : 1);
  for (const n of [...names].sort((a, b) => secs(b) - secs(a) || (a < b ? -1 : 1))) {
    const i = load.indexOf(Math.min(...load)); load[i] += secs(n); parts[i].push(n);
  }
  return parts;
}
const partFlag = (flags.find(f => f.startsWith('--part=')) || '').slice(7);
let part = 0, parts = 0;
if (partFlag) {
  const m = /^(\d+)\/(\d+)$/.exec(partFlag); part = m ? +m[1] : 0; parts = m ? +m[2] : 0;
  if (!m || part < 1 || part > parts || parts > 64) { sayErr(`--part wants 1/10 to 10/10, not "${partFlag}"`); process.exit(1); }
  let times = {};
  try { times = JSON.parse(readFileSync(join(__dir, 'suite-times.json'), 'utf8')); } catch (e) { sayErr('no times on record, sharing out evenly: ' + e.message); }
  const mine = new Set(shareOut(suites, parts, times)[part - 1]);
  for (let i = suites.length - 1; i >= 0; i--) if (!mine.has(suites[i].name)) suites.splice(i, 1);
}

/* What WOULD run, without running it. The selection is the thing that was
   broken, and a test for it cannot be "run the suite and count" - that is the
   suite. This makes the choice inspectable on its own. */
if (flags.includes('--list')) {
  /* WRITTEN SYNCHRONOUSLY, BECAUSE SOMETHING IS READING THIS.

     `console.log` in a loop followed by `process.exit(0)` loses its tail. To a
     TTY that is invisible; to a PIPE it is not, because Node's stdout is
     asynchronous there and exit does not wait for the queued writes.

     It cost 130 suites. The guard that checks this selection shells out with
     stdio 'pipe', and under the gate's parallel load the write was cut at 177
     lines of 307 - reporting that the runner silently skipped everything
     alphabetically after "an-export-that-says-it-is-complete". The runner was
     fine. The listing was truncated, and the same command run by hand printed
     all 307 every time, which is what makes this kind of failure so hard to
     believe when it is real. Six runs in a loop reproduced it once: 307, 307,
     307, 231, 307, 307.

     The identical defect was fixed in check.mjs earlier, with a test that
     pushes 4MB through a real pipe to prove it. That fix went to the one
     caller I was looking at. This is the other one. */
  say(suites.map(s => s.name).join('\n') + '\n');
  process.exit(0);
}

/* ── HOW MANY AT ONCE ──────────────────────────────────────────────────────

   Every suite was run one after another, and the browser-driven ones are the
   overwhelming majority of the clock: each boots Chromium, loads the app, and
   drives it. Serially that is hours on a four-core machine that is idle for
   most of them, and a gate somebody has to plan their afternoon around is a
   gate they stop running before pushing - which is the failure that matters,
   because an unrun check is not a check.

   The only thing that made serial necessary was the harness counting ports up
   from a fixed number. It asks the kernel for a free one now, so two suites
   running at once cannot take the same port, and there is nothing else shared
   between them: each is its own process with its own server and its own
   browser.

   Default is the core count, capped at 4 - past that the browsers contend for
   CPU and the wall clock stops improving. `--jobs=N` overrides it and
   `--serial` is `--jobs=1`, which is what to reach for when a failure might be
   about ordering and needs to be reproduced without interleaving. */
const JOBS = (() => {
  if (flags.includes('--serial')) return 1;
  const j = flags.find(f => f.startsWith('--jobs='));
  if (j) return Math.max(1, Math.min(16, parseInt(j.slice(7), 10) || 1));
  /* AMV_TEST_JOBS does the same from the environment, so the gate can be run
     with fewer browsers at once on a machine short of CPU while its own call
     to this runner stays the bare, unfiltered one the shortcut suite checks.
     It changes how many run together, never which. */
  const e = parseInt(process.env.AMV_TEST_JOBS || '', 10);
  if (e > 0) return Math.max(1, Math.min(16, e));
  return Math.max(1, Math.min(4, cpus().length || 1));
})();

/* Say what was selected. A run that quietly covers one file looks exactly like
   a run that covers all of them once the output scrolls. */
sayLine(`\x1b[2mselected ${suites.length} suite(s)` +
  (dirFilter ? ` in tests/${dirFilter}/` : nameFilter ? ` matching "${nameFilter}"` : part ? '' : ' (all)') +
  (part ? `, part ${part} of ${parts}` : '') + `, ${JOBS} at a time\x1b[0m`);

/* OUTPUT IS BUFFERED PER SUITE AND PRINTED WHOLE.

   'inherit' was right when one child spoke at a time. With several it
   interleaves them line by line, so a failing assertion appears under whichever
   suite header happened to be printed last - a report that is not merely hard
   to read but actively wrong about which suite failed.

   So each child writes into its own buffer and the whole thing is printed, with
   its header, when that suite finishes. The suites are still reported in the
   order they were selected, not the order they happened to finish, so two runs
   of the same tree read the same. */
/* A SUITE THAT HANGS USED TO HANG THE WHOLE GATE, FOR EVER.

   There was no ceiling here. A suite that never exits held its slot, held the
   lock, and held a browser, and the gate sat in "All test suites…" until
   somebody noticed. Then the NEXT gate failed with "Another test run is
   already going", which points at concurrency - the one thing that was not
   wrong - and says nothing about the suite that is actually stuck.

   It is not hypothetical and it is not exotic: `page.evaluate` awaits a
   promise the page returns, so a suite that hands back an unresolved dialog
   waits for a click that only it could produce. That cost a 21-minute gate
   run and eight minutes of a wedged lock, and the transcript blamed the
   wrong thing at every step.

   So each suite gets a ceiling. Generous - ten minutes, when the slowest here
   is well under one - because this is a backstop against a hang, not a
   performance budget, and a timeout that fires on a merely slow machine is a
   timeout somebody raises until it is useless.

   Killed by process GROUP, which is why the child is spawned detached. A
   suite's browser is a tree of its own; signalling the node process alone
   leaves chromium running, which is most of what was actually stuck.

   And it resolves as a FAILURE that says so, in the suite's own buffer, so
   the transcript names the suite that hung instead of describing a lock. */
const SUITE_TIMEOUT_MS = Math.max(30000, +process.env.AMV_SUITE_TIMEOUT_MS || 600000);
const run = (s) => new Promise((resolve) => {
  const chunks = [];
  const started = Date.now();
  const p = spawn('node', [s.path], {
    stdio: ['ignore', 'pipe', 'pipe'], cwd: ROOT,
    detached: process.platform !== 'win32',
  });
  let done = false;
  const settle = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
  const killTree = () => {
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-p.pid, 'SIGKILL');
    } catch (e) {
      /* Already gone, or never grouped. Falls back to the child alone rather
         than leaving it running because the group call failed. */
      try { p.kill('SIGKILL'); } catch (e2) {}
    }
  };
  const timer = setTimeout(() => {
    killTree();
    const secs = Math.round((Date.now() - started) / 1000);
    chunks.push(Buffer.from(
      `\n\x1b[31mTIMED OUT after ${secs}s and was killed.\x1b[0m\n` +
      `Nothing below this line ran. A suite that hangs is usually waiting on ` +
      `something that cannot happen -\nthe common one is returning a promise ` +
      `from page.evaluate that only a click would settle.\n` +
      `Raise AMV_SUITE_TIMEOUT_MS if this suite is genuinely this slow.\n`));
    settle({ name: s.name, code: 1, out: Buffer.concat(chunks), timedOut: true });
  }, SUITE_TIMEOUT_MS);
  p.stdout.on('data', (d) => chunks.push(d));
  p.stderr.on('data', (d) => chunks.push(d));
  /* A suite that cannot be spawned at all resolves like one that failed, rather
     than leaving a promise nobody settles and a run that hangs for ever with no
     output. */
  p.on('error', (e) => settle({ name: s.name, code: 1, out: Buffer.from(String(e && e.message || e) + '\n') }));
  /* ENDED FROM OUTSIDE, OR WITHOUT A WORD, IS SAID (Dec 22). A suite that something kills has no exit
     code and prints nothing, so the transcript held its name and an empty space, and nobody could tell
     a crash of the machine from a suite that failed. It fails either way; now it says which. */
  p.on('close', (code, signal) => {
    if (code === null) chunks.push(Buffer.from(`\nThis suite was ended by ${signal || 'the system'} after ${Math.round((Date.now() - started) / 100) / 10}s, before it finished.\n`));
    else if (code !== 0 && !chunks.length) chunks.push(Buffer.from(`\nThis suite ended with code ${code} and printed nothing.\n`));
    settle({ name: s.name, code: code === null ? 1 : code, out: Buffer.concat(chunks), secs: Math.round((Date.now() - started) / 100) / 10 }); });
});

/* WHICH TREE THIS IS. A record from another commit proves nothing about this one. */
const treeNow = () => { try { return execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return ''; } };

/* ── EVERYTHING, PROVED ELSEWHERE ───────────────────────────────────────────

   The gate asks the same question it always asked - did every suite pass - of the
   records ten machines wrote instead of running them again. It is answered from
   the files in tests/ here, never from what the records claim to hold: a suite
   nobody ran, one that ran twice, a part that never reported and a record made
   from another tree each fail, by name. */
function proved(dir) {
  const bad = [], got = new Map(), seen = new Set(), tree = treeNow(); let of = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.json') ? [join(d, e.name)] : []);
  let files = []; try { files = walk(dir); } catch (e) { bad.push(`the records could not be read (${e.message})`); }
  for (const f of files) {
    let r = null; try { r = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { bad.push(`${f} is not a record`); continue; }
    if (!tree || r.tree !== tree) { bad.push(`part ${r.part} was run on another tree (${String(r.tree).slice(0, 12)}, this is ${tree.slice(0, 12)})`); continue; }
    of = of || r.of; if (r.of !== of || seen.has(r.part)) { bad.push(`part ${r.part} of ${r.of} was reported twice or by another split`); continue; }
    seen.add(r.part);
    for (const s of r.suites || []) { if (got.has(s.name)) bad.push(`${s.name} is in two parts`); got.set(s.name, s); }
  }
  for (let i = 1; i <= (of || 1); i++) if (!seen.has(i)) bad.push(`part ${i} never reported`);
  return { bad, results: suites.map(s => { const r = got.get(s.name); return r ? { name: s.name, code: r.code, out: Buffer.from(String(r.out || '')), secs: r.secs } : { name: s.name, code: 1, out: Buffer.from('no part reported this suite\n') }; }) };
}

let results = new Array(suites.length);
if (PROVED) {
  const p = proved(PROVED); results = p.results;
  for (const r of results) if (r.code !== 0) { sayLine(`\n\x1b[1m\x1b[36m━━━ ${r.name} ━━━\x1b[0m`); sayLine(r.out.toString()); }
  for (const b of p.bad) sayErr('\x1b[31m' + b + '\x1b[0m');
  if (p.bad.length) { sayLine(`\n\x1b[31mThe records do not prove this tree: ${p.bad.join('; ')}\x1b[0m`); process.exit(1); }
  sayLine(`\x1b[2m${results.length} suite(s) proved in parts, on this tree\x1b[0m`);
} else {
  let next = 0;
  let printed = 0;
  /* Printed in SELECTION order however they finish, so the transcript of a
     parallel run is identical to a serial one. A suite that finished early
     waits its turn in the buffer. */
  const flush = () => {
    while (printed < results.length && results[printed]) {
      const r = results[printed];
      sayLine(`\n\x1b[1m\x1b[36m━━━ ${r.name} ━━━\x1b[0m`);
      /* Never process.stdout.write, which the exit below outruns: on Dec 25 the output of a third
         of the suites was missing from a red run's log, and so was the reason it was red. */
      if (r.out && r.out.length) say(r.out.toString());
      printed++;
    }
  };
  /* PROGRESS, SEPARATELY FROM THE TRANSCRIPT.

     Printing in selection order means a slow suite early in the list holds back
     everything that finished behind it, so for minutes at a time the screen
     shows nothing at all and a working run is indistinguishable from a hung
     one. The count goes to STDERR, which is not the transcript, so it can say
     what is happening without getting into the record the gate reads. */
  let done = 0;
  const tick = (name) => {
    done++;
    if (!process.stderr.isTTY) return;
    const line = `  [${done}/${suites.length}] ${name}`;
    process.stderr.write('\r\x1b[2K\x1b[2m' + line.slice(0, 100) + '\x1b[0m');
    if (done === suites.length) process.stderr.write('\r\x1b[2K');
  };
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= suites.length) return;
      if (suites[i].exclusive) continue;      // already run, alone, above
      results[i] = await run(suites[i]);
      tick(suites[i].name);
      flush();
    }
  };
  /* Alone first, with nothing else started. */
  for (let i = 0; i < suites.length; i++) {
    if (!suites[i].exclusive) continue;
    results[i] = await run(suites[i]);
    tick(suites[i].name);
    flush();
  }
  await Promise.all(Array.from({ length: Math.min(JOBS, suites.length) }, worker));
  flush();
}

/* ONCE MORE, ALONE - ONLY WHEN ASKED (AMV_TEST_RETRY_ALONE=1).

   On a small machine a browser suite sharing the CPU with three others can
   miss a wait that it makes with room to spare on its own, and the failure
   says nothing about the product. Every such failure in one night passed when
   run again by itself. So a failure in the pool may be run once more with
   nothing else in flight; one that fails again fails, and one that passes is
   NAMED in the summary as having failed under load, never silently forgiven.

   Off by default, and CI does not set it: the gate that decides whether code
   ships stays the strict one. This is for iterating on a machine that cannot
   give four browsers a core each. */
const retried = [];
if (process.env.AMV_TEST_RETRY_ALONE === '1' && !PROVED) {
  for (let i = 0; i < results.length; i++) {
    if (!results[i] || results[i].code === 0) continue;
    const again = await run(suites[i]);
    if (again.code === 0) { retried.push(results[i].name); results[i] = Object.assign({}, again, { retried: true }); }
  }
}
const failed = results.filter(r => r.code !== 0);
/* What each suite said, for the gate and for the next share-out. The whole output of a
   failure, so one log holds every reason. */
{ const at = (flags.find(f => f.startsWith('--record=')) || '').slice(9);
  if (at) writeFileSync(at, JSON.stringify({ tree: treeNow(), part: part || 1, of: parts || 1,
    suites: results.map(r => ({ name: r.name, code: r.code, secs: r.secs || 0, ...(r.code ? { out: r.out.toString().slice(-60000) } : {}) })) }) + '\n');
  /* And in the log, which scripts/suite-times.mjs reads to share the suites out evenly. */
  if (at) say('SECONDS ' + JSON.stringify(Object.fromEntries(results.map(r => [r.name, r.secs || 0]))) + '\n'); }
sayLine('\n\x1b[1m════════ SUMMARY ════════\x1b[0m');
results.forEach(r => {
  sayLine(r.code === 0
    ? `  \x1b[32m✓ ${r.name}\x1b[0m`
    : `  \x1b[31m✗ ${r.name}\x1b[0m`);
});

if (failed.length) {
  /* Written synchronously: this line is immediately followed by an exit, and
     it is the line check.mjs reads to say WHICH suites failed. */
  if (retried.length) sayLine(`\n\x1b[33mFailed beside other suites and passed alone (AMV_TEST_RETRY_ALONE): ${retried.join(', ')}\x1b[0m`);
  sayLine(`\n\x1b[31m${failed.length} suite(s) FAILED\x1b[0m`);
  process.exit(1);
}
if (retried.length) sayLine(`\n\x1b[33mFailed beside other suites and passed alone (AMV_TEST_RETRY_ALONE): ${retried.join(', ')}\x1b[0m`);
sayLine(`\n\x1b[32mAll ${results.length} suites passed\x1b[0m`);

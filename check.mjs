#!/usr/bin/env node
/* ─────────────────────────────────────────────────────────────────────────
   AMV HEALTH GATE  -  `npm run check`

   One command, one answer: is this safe to ship?

   It runs the whole gauntlet in fail-fast order (cheapest checks first so a
   syntax slip doesn't wait behind the full test suite):

     1. Syntax        - node --check on both source files
     2. Worker module - the Worker must load as an ES MODULE, not just parse as
                        a script (node --check passes on a Worker that would
                        fail to deploy; this catches that gap)
     3. Build         - a fresh build, then verify index.html actually reflects
                        current source (the "stale build" trap)
     4. Tests         - every suite
     5. Preflight     - the deploy config is valid

   Exit 0 = green, ship it. Exit 1 = red, with the first failure spelled out.
   No keys required.
   ───────────────────────────────────────────────────────────────────────── */
import { gzipSync } from 'zlib';
import { execSync } from 'child_process';
import { readFileSync, existsSync, writeFileSync, writeSync, readdirSync, statSync, unlinkSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { tmpdir } from 'os';
import { codeOnly } from './tests/lib/source.mjs';
import { renderCapabilities } from './tools/capabilities-doc.mjs';
import { silencedFailures, BASELINE as SILENCED_BASELINE } from './scripts/silenced-failures.mjs';
import { unusedStyles, unbalancedSelectors } from './scripts/unused-styles.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const R = (p) => join(ROOT, p);
/* The app's code is a file the page names (app.<hash>.js, build.mjs step 3),
   not a block inside it. What a visitor downloads is the page plus that file. */
function pageCode(html, dir = '') {
  const m = String(html || '').match(/<script src="\/(app\.[a-f0-9]{12}\.js)"[^>]*data-amv-app/);
  if (!m) return '';
  const f = R(dir ? dir + '/' + m[1] : m[1]);
  return existsSync(f) ? readFileSync(f, 'utf8') : '';
}
const G = '\x1b[32m', RED = '\x1b[31m', Y = '\x1b[33m', DIM = '\x1b[2m', B = '\x1b[1m', X = '\x1b[0m';

// --fast skips the full test-suite step. Used by the gate's own self-test so it
// can verify fail-fast behaviour WITHOUT recursively re-running every suite
// (which would include the self-test, causing runaway recursion).
const FAST = process.argv.includes('--fast');

/* WHAT THE GATE ACTUALLY PROVES IS A TREE, SO A TREE IS WHAT IT RECORDS.

   This captured HEAD, and the sync hook moved main only when the marker equalled
   HEAD. Both were reasonable and together they made main unmovable under the
   ordinary way of working: edit, run the gate, commit. The gate records the
   commit that exists WHILE it runs - the one BEFORE the changes it is testing -
   and committing then moves HEAD past it. The marker can never catch up.

   Measured: main sat at one commit for a day and a half while six proven ones
   piled up behind it, CI never saw a fix because it only runs on main, and the
   deploy that follows CI was skipped every time. Nothing was broken and nothing
   said anything; work simply stopped reaching the live Worker. A silent freeze
   is the worst version of this, because the fix you believe you shipped is the
   one that is not there - a sign-out fix, in the run that found it.

   A tree hash fixes it because it is the thing being tested. Build it in a
   THROWAWAY index so the real one is untouched: adding everything to a
   temporary index and writing it out gives the hash of the working tree exactly
   as it stands, ignored files excluded by the same rules as any other add.
   Commit those files and HEAD's tree is that same hash, so the marker matches
   whichever order somebody works in. Change a file afterwards and it does not,
   which is the outcome that was wanted all along. */
const TREE_AT_START = (() => {
  try {
    const idx = join(tmpdir(), 'amv-gate-index-' + process.pid);
    const env = Object.assign({}, process.env, { GIT_INDEX_FILE: idx });
    execSync('git add -A', { cwd: ROOT, stdio: 'pipe', env });
    const t = execSync('git write-tree', { cwd: ROOT, stdio: 'pipe', env }).toString().trim();
    try { unlinkSync(idx); } catch (e) {}
    return t;
  } catch (e) { return ''; }
})();

/* ONE GATE AT A TIME.

   Two gates running together rebuild index.html on top of each other and then
   fight over the ports the suites bind, and the second one loses with
   EADDRINUSE - which surfaces as suites failing, so a green product reads as a
   red gate. That is not hypothetical: it is what turned an overnight run red,
   and the time after it went into deciding whether the product had broken
   rather than into the product.

   The runner takes its own lock for the port half of that. This one is here so
   the second gate stops BEFORE it rebuilds over the first one's artifact. The
   two locks are separate files on purpose: this gate's own child runner must
   still be able to take the runner lock. */
const GATE_LOCK = R('.gate.lock');
function gateHeldBy() {
  try {
    const pid = parseInt(readFileSync(GATE_LOCK, 'utf8').trim(), 10);
    if (!pid) return 0;
    try { process.kill(pid, 0); return pid; }   // signal 0 asks "does it exist?"
    catch (killErr) { return 0; }               // stale - the writer is gone
  } catch (readErr) { return 0; }
}
/* --fast does NOT take this lock, and must not. The gate's own self-test
   (tests/worker/check.test.mjs) runs `check.mjs --fast` as a child WHILE the
   full gate is running, to prove the gate still fails on a syntax error - so
   locking --fast would make the gate fail itself. It is also the iteration
   loop, which skips the suites entirely and so binds no ports. What needs to
   be exclusive is the long run that rebuilds and then holds every port. */
if (!FAST) {
  const held = gateHeldBy();
  if (held) {
    console.error(RED + 'Another gate run is already going (pid ' + held + ').' + X);
    console.error('Two gates rebuild over each other and collide on ports, so this stops here.');
    console.error('Wait for it to finish, or stop it, then run again.');
    process.exit(1);
  }
  try { writeFileSync(GATE_LOCK, String(process.pid)); } catch (e) {}
  const drop = () => { try { if (gateHeldBy() === process.pid) execSync('rm -f ' + JSON.stringify(GATE_LOCK)); } catch (dropErr) {} };
  process.on('exit', drop);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { drop(); process.exit(130); });
  }
}

const t0 = Date.now();
let stepNum = 0;
/* Kept in step with the stages below. Adding the dependency audit without
   updating this printed "[8/7]", and the fast total was two out as well - small
   things, and they read as nobody looking at the screen they are on.
   Full: syntax, worker, build, suites, bare classes, dead guards, page weight,
   deps, real runtime, preflight.
   Fast skips the two that need a clear machine and a long wait (suites, runtime). */
const TOTAL = FAST ? 22 : 27;
/* Stages that ran but did nothing, so the final verdict can say so instead of
   letting a green tick stand in for work that never happened. */
const skipped = [];

/* Run a step. `fn` should throw (with a helpful message) on failure. */
/* A step may return a string. It is printed beside the tick, and it exists for
   one case: a stage that legitimately did NOT run.

   The real-runtime stage skips when wrangler cannot start, which is right - a
   gate that goes red for a reason that is not the code teaches people to
   ignore it. But step() only shows output on failure, so a skip printed a
   green tick and looked exactly like twenty-seven checks passing. That is the
   shape this file has been bitten by twice: a guard that cannot fail. If a
   stage did nothing, the screen has to say so. */
function step(label, fn) {
  stepNum++;
  process.stdout.write(`  ${DIM}[${stepNum}/${TOTAL}]${X} ${label}… `);
  const s = Date.now();
  try {
    const note = fn();
    const tail = note ? ` ${Y}(${note})${X}` : '';
    console.log(`${G}✓${X} ${DIM}(${Date.now() - s}ms)${X}${tail}`);
    if (note) skipped.push(`${label} - ${note}`);
  } catch (e) {
    /* WHY THIS WRITES TO FD 1 INSTEAD OF USING console.log.

       A failing gate has to say WHICH suite failed, and on CI it did not - the
       run went red and the log stopped in the middle of an unrelated suite,
       with no summary and no failing assertion anywhere in it. It read like the
       runner had crashed. It had not.

       When Node's stdout is a PIPE, writes are asynchronous. That is what CI
       gives a step, and what a laptop does NOT: a terminal and a redirect to a
       file are both synchronous, so the same code prints everything locally and
       is cut off in CI. `process.exit()` does not flush what is still queued, so
       the tail of a multi-megabyte failure message - the part carrying the
       summary that names the failing suites - was dropped every time.

       So the gate was capable of failing in a way that could not be read, on the
       one surface where reading it is all you can do. `writeSync` on fd 1 is
       synchronous whatever stdout is attached to, and the exit happens after the
       bytes are gone. */
    const say = (t) => {
      /* No console.log fallback: falling back to the asynchronous path on the
         one write that must not be lost would reintroduce exactly this bug,
         quietly, on whichever machine happened to take the fallback. writeSync
         can report EAGAIN on a pipe whose reader is behind - the answer to that
         is to try the rest again, not to give up on it. */
      const buf = Buffer.from(t, 'utf8');
      let off = 0;
      while (off < buf.length) {
        try { off += writeSync(1, buf, off, buf.length - off); }
        catch (err) { if (err && (err.code === 'EAGAIN' || err.code === 'EINTR')) continue; return; }
      }
    };
    say(`${RED}✗${X}\n`);
    say(`\n${B}${RED}FAILED:${X} ${label}\n\n`);
    say(`${e.message}\n`);
    say(`\n${B}${RED}✗ NOT shippable${X} - fix the above, then run ${B}npm run check${X} again.\n\n`);
    process.exit(1);
  }
}

/* Run a shell command; on failure, throw an Error carrying its output. */
/* THE GATE REPORTED "NOT SHIPPABLE" BECAUSE THE SUITE PRINTED TOO MUCH.

   execSync defaults to a one-megabyte output buffer. The full suite prints
   slightly over that - it crossed the line when this session added ten test
   files - and node then KILLS the child and throws. The catch below dumped the
   truncated output and the gate said "NOT shippable - fix the above", with
   nothing above to fix, because the summary line naming the failing suite was
   in the part that never arrived.

   Every one of the 287 suites was passing while it said that. It took an hour
   to find, and it was the second gate failure in a row, which is the worst
   property this could have had: a control that cries wolf teaches people to
   stop believing it, and it would have said NOT shippable for ever - the output
   only grows.

   Two changes. The buffer is large enough that output size cannot decide
   shippability. And the two failures are told apart: a command that FAILED and
   a command that talked too much are different problems, and answering both
   with the same sentence is what hid this. */
const SH_MAX_BUFFER = 256 * 1024 * 1024;

function sh(cmd) {
  try {
    return execSync(cmd, { cwd: ROOT, stdio: 'pipe', maxBuffer: SH_MAX_BUFFER }).toString();
  } catch (e) {
    /* Node reports this as ENOBUFS, and on some versions only as a message. */
    if (e && (e.code === 'ENOBUFS' || /maxBuffer/i.test(String(e.message || '')))) {
      throw new Error(
        `The output of \`${cmd}\` exceeded ${Math.round(SH_MAX_BUFFER / 1048576)}MB and the run was killed.\n` +
        'This is NOT a test failure - nothing below it ran to completion, and no suite reported anything.\n' +
        'Raise SH_MAX_BUFFER in check.mjs, or run the command directly to see what it says.');
    }
    const out = (e.stdout || '').toString() + (e.stderr || '').toString();
    throw new Error(out.trim() || `command failed: ${cmd}`);
  }
}

console.log(`\n${B}AMV health gate${X} ${DIM}- full shippability check${X}\n`);

/* ── 1. Syntax ───────────────────────────────────────────────────────────── */
/* THE CLIENT IS THE PAGE AND THE FILES IT FETCHES ON FIRST USE.

   office.js, sheet.js and admin.js left the page to keep it light, and a
   stage that reads only app.js would then pass on code it never looked at -
   "nothing does X" is trivially true of a file X was moved out of. Every
   static stage that asks a question of the whole client reads all of it. */
const CLIENT_FILES = ['app.js', 'src/office/office.js', 'src/sheet/sheet.js', 'src/crew/crew-data.js', 'src/admin/admin.js'];
const clientSrc = () => CLIENT_FILES.filter(f => existsSync(R(f))).map(f => readFileSync(R(f), 'utf8')).join('\n;\n');

step('Syntax (app.js + amv-backend.js)', () => {
  for (const f of ['app.js', 'amv-backend.js']) {
    if (!existsSync(R(f))) throw new Error(`${f} is missing`);
    sh(`node --check "${R(f)}"`);
  }
});

/* ── 2. Worker loads as a MODULE ─────────────────────────────────────────── */
step('Worker loads as an ES module', () => {
  // node --check passes on a file that parses but fails to import (bad export,
  // top-level await misuse, etc). Actually import it and fail on SyntaxError.
  const path = R('amv-backend.js').replace(/\\/g, '/');
  sh(`node -e "import('file://${path}').catch(e=>{if(e instanceof SyntaxError){console.error(e.message);process.exit(1)}})"`);
});

/* ── 3. Fresh build + not stale ──────────────────────────────────────────── */
step('Build is fresh (index.html reflects source)', () => {
  /* The Worker is built from src/worker. Compared BEFORE the build rewrites
     it, so a hand edit to amv-backend.js - or a source change nobody rebuilt -
     fails here by name instead of being overwritten or shipped stale. */
  {
    const files = readdirSync(R('src/worker')).filter(f => /\.js$/.test(f)).sort();
    const want = files.map(f => readFileSync(R('src/worker/' + f), 'utf8')).join('');
    const have = existsSync(R('amv-backend.js')) ? readFileSync(R('amv-backend.js'), 'utf8') : '';
    if (want !== have)
      throw new Error('amv-backend.js does not match src/worker/*.js. Edit src/worker, never amv-backend.js, then run node build.mjs.');
  }
  /* The readable capability page, the same way and for the same reason: it
     is the registry rendered (tools/capabilities-doc.mjs), never a hand-kept
     copy, and a stale or hand-edited one is named before the build replaces it. */
  {
    const page = existsSync(R('docs/CAPABILITIES.md')) ? readFileSync(R('docs/CAPABILITIES.md'), 'utf8') : '';
    if (page !== renderCapabilities(JSON.parse(readFileSync(R('docs/capabilities.json'), 'utf8')), (f) => readFileSync(R(f), 'utf8')))
      throw new Error('docs/CAPABILITIES.md is not what docs/capabilities.json renders. Edit the registry, never the page, then run node build.mjs.');
  }
  sh('node build.mjs');
  const html0 = existsSync(R('index.html')) ? readFileSync(R('index.html'), 'utf8') : '';
  const html = html0 + pageCode(html0);
  const app = existsSync(R('app.js')) ? readFileSync(R('app.js'), 'utf8') : '';
  // pick a few distinctive current-source markers; if app.js has them but the
  // built html doesn't, the build didn't actually pick up the latest source.
  const markers = ['_admGrowthBlock', 'openResearchWatch', '_abuseRecord'];
  const missing = markers.filter(m => app.includes(m) && !html.includes(m));
  if (missing.length)
    throw new Error(`index.html is STALE - missing ${missing.join(', ')}. The build did not pick up current app.js.`);
});

/* ── 3b. THE TEST PORTS WERE A STAGE, AND ARE NOT ONE ANY MORE ─────────────

   There was a check here that port 9100 was free. The e2e harness counted
   ports up from that number, so a leftover server or a second gate meant every
   browser-driven suite died with EADDRINUSE and the run reported fifty-odd
   failures that said nothing about the code. It cost two full gate runs before
   it was worth a stage.

   The harness asks the kernel for a free port now (`listen(0)`), which is also
   what let the suites start running several at a time. There is no fixed port
   left to be occupied, so the guard has nothing to guard and a stage that
   cannot fail is worse than no stage - it teaches people that a green tick
   means something was checked. */

/* ── 4. All test suites ──────────────────────────────────────────────────── */
/* LEAD WITH THE ANSWER, AND PRINT ONLY WHAT IS BEING ASKED ABOUT.

   `sh` throws carrying the runner's ENTIRE output - every tick of 296 suites,
   several megabytes of it - and the names of the suites that failed are in the
   summary at the very bottom. Reading a gate failure meant scrolling past
   everything that worked to reach the four lines that did not.

   The names go first now, and the body is cut down to the sections belonging to
   the suites that actually failed. Nothing is hidden: the run is still on disk,
   and the message says where. */
function _failureReport(fullOutput) {
  const plain = fullOutput.replace(/\x1b\[[0-9;]*m/g, '');
  const failing = (plain.match(/^\s*✗ (?:e2e|worker)\/\S+/gm) || [])
    .map((l) => l.replace(/^\s*✗ /, '').trim());
  if (!failing.length) return fullOutput;

  /* Split on the runner's own suite banner so each section can be matched back
     to the name that headed it. */
  const parts = plain.split(/^━━━ (\S+) ━━━$/m);
  const sections = new Map();
  for (let i = 1; i < parts.length; i += 2) {
    /* Cut at the summary. The LAST suite's section otherwise runs on into the
       runner's own ✓/✗ list, which makes a suite that printed nothing look like
       it printed plenty - and that is exactly the case this needs to detect. */
    sections.set(parts[i], String(parts[i + 1] || '').split('════════ SUMMARY')[0]);
  }

  /* A suite that DIES rather than fails prints nothing between its banner and
     the next one: the runner gives each child stdio:'inherit', so a startup
     crash writes to stderr, and stderr arrives concatenated after all of stdout
     rather than inside the section it belongs to. The first version of this
     reported an empty body and left "1 suite(s) failed:" with nothing under it -
     which is the same unreadable failure the flush fix was supposed to end,
     arriving by a different route.

     So an empty section falls back to the tail of the whole run, which is where
     that stderr actually is. */
  const tailOfRun = plain.split('\n').filter((l) => l.trim()).slice(-25).join('\n');
  const bodies = failing.map((name) => {
    const body = sections.get(name);
    const lines = (body || '').split('\n').filter((l) => l.trim());
    if (!lines.length) {
      return `━━━ ${name} ━━━\n`
        + `  (it printed nothing of its own - it died rather than failed.\n`
        + `   The end of the whole run follows, which is where a crash lands:)\n`
        + tailOfRun;
    }
    /* Keep the tail: assertions print as they go and the failures are at the end
       of a suite's own output, next to its count line. */
    return `━━━ ${name} ━━━\n` + lines.slice(-40).join('\n');
  });

  return `${failing.length} suite(s) failed:\n  ` + failing.join('\n  ') + '\n\n'
    + bodies.join('\n\n') + '\n\n'
    + `(only the failing suites are shown; pass one of those names to the runner to work on it alone)`;
}

if (!FAST) step('All test suites', () => {
  let out;
  try {
    out = sh('node tests/run.mjs');
  } catch (e) {
    throw new Error(_failureReport(String((e && e.message) || '')));
  }
  // run.mjs exits non-zero on failure (so sh would throw), but double-check the
  // summary line so a silent pass-through can't slip by.
  if (!/All \d+ suites passed/.test(out)) {
    const tail = out.split('\n').slice(-12).join('\n');
    throw new Error(`the suite did not report a clean pass:\n${tail}`);
  }
});

/* ── A COMMENT THAT CLOSED EARLY DELETED A WHOLE LAYER ──────────────────────
   LAYER A177 was written, built, screenshotted and measured three times, and
   every measurement came back saying its rules had no effect. They had no
   effect because the note above them contained a close-comment marker in the
   middle of its prose: the comment ended there, the remaining sentences were
   parsed as a selector, and the media block that followed became part of it.
   The whole layer never entered the CSSOM.

   Nothing saw it. The build validated, the fast gate passed all twelve stages,
   styles.css still looked like a stylesheet, and the browser reported the
   surviving selectors as matching - they did match, they just never carried
   any declarations. Three separate attempts at that layout were spent editing
   a file that was not being read.

   THE RULE. Outside a comment and outside a string, a close-comment marker is
   never valid CSS, and an unclosed open marker swallows the rest of the file.
   Both are always bugs, so this is a scan with no judgement in it and no
   allow-list to keep. */
step('No stylesheet comment closes early', () => {
  const CLOSE = String.fromCharCode(42, 47);
  for (const file of ['styles.css', 'index.html']) {
    const raw = readFileSync(R(file), 'utf8');
    /* index.html carries the generated copy between the BUILD:CSS markers; the
       shell around it is HTML, where the marker is ordinary text. */
    const css = file === 'index.html' ? (raw.split('BUILD:CSS')[1] || '') : raw;
    let i = 0, line = 1, inComment = false, openedAt = 0, quote = '';
    while (i < css.length) {
      const c = css[i];
      if (c === '\n') line++;
      if (inComment) {
        if (css.startsWith(CLOSE, i)) { inComment = false; i += 2; continue; }
        i++; continue;
      }
      if (quote) {
        if (c === '\\') { i += 2; continue; }
        if (c === quote) quote = '';
        i++; continue;
      }
      if (c === '"' || c === "'") { quote = c; i++; continue; }
      if (c === '/' && css[i + 1] === '*') { inComment = true; openedAt = line; i += 2; continue; }
      if (css.startsWith(CLOSE, i))
        throw new Error(`${file} line ${line}: a close-comment marker outside any comment. `
          + 'A comment above it closed early, so the prose that follows is being parsed as a '
          + 'selector and the rules after that are silently discarded.');
      i++;
    }
    if (inComment)
      throw new Error(`${file}: the comment opened on line ${openedAt} is never closed, `
        + 'so the rest of the stylesheet sits inside it and does nothing.');
  }
});

/* ── A CLASS THAT NAMES A LOOK NOTHING GIVES IT ──────────────────────────
   The sibling of the stage below, and it exists for the same reason: three
   real defects found by one scan, none of which any suite could see.

     The GO-LIVE screen - the one somebody reads to decide whether AMV can
     launch - had .gl-row, .gl-ic, .gl-tag, .gl-body, .gl-label and .gl-how in
     its markup and rules for none of them, so it rendered as stacked
     default-weight divs. Sixteen green assertions over that screen did not
     notice, because "does it contain the word required" is true either way.

     The CHECKOUT SHEET's .pay-body, and the whole "Secure checkout is not
     connected yet" panel, the same - on the screen that takes money.

     And FOUR MODALS used .ovr-bg / .ovr-card, which have never existed; the
     real classes are .ov and .ob. Measured side by side, the forked pair came
     out position:static, z-index:auto, no backdrop, no card, no centring - so
     a purchase refusal and an abuse report rendered as loose text at the top
     of the page with the app still clickable behind them.

   A class name is a PROMISE about appearance. Nothing in a build checks that
   the promise is kept, and CSS has no compiler to notice, so the gap simply
   accumulates until somebody happens to look at that screen.

   THE RULE. A class written into a static class attribute must either have a
   rule in styles.css, be read back by the code (querySelector, closest,
   classList.contains, matches), or be named below with a reason somebody typed.
   Dynamic class attributes - anything built by concatenation - are skipped:
   this cannot know what they evaluate to, and guessing would produce exactly
   the false positives that get a check switched off. */
step('No class is applied without something to apply', () => {
  /* Named, so a scanner that breaks says so rather than blaming the code. */
  const css = readFileSync(R('styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const defined = new Set();
  for (const m of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) defined.add(m[1]);

  /* app.js is the whole client; index.html contributes only its hand-written
     shell, because everything after the BUILD:JS marker is app.js again and
     counting it twice proves nothing. */
  const shell = readFileSync(R('index.html'), 'utf8').split('BUILD:JS')[0];
  const src = clientSrc() + '\n' + shell;

  const queried = new Set();
  for (const m of src.matchAll(/(?:querySelector(?:All)?|closest|getElementsByClassName|matches)\(\s*['"`]([^'"`]+)['"`]/g))
    for (const c of m[1].split(/[^\w-]+/)) if (c) queried.add(c);
  for (const m of src.matchAll(/classList\.contains\(\s*['"`]([\w-]+)/g)) queried.add(m[1]);

  if (defined.size < 400 || queried.size < 50)
    throw new Error(`the class scan found ${defined.size} styled and ${queried.size} queried names, `
      + 'which cannot be right - the scanner is broken, not the code.');

  /* Every one of these was measured before it was written down. The reason is
     the point: an entry with no reason is a hole with a comment over it, and
     the next person needs to know whether this was decided or merely tolerated. */
  const ALLOWED = {
    /* A third party finds the element by this exact class. Renaming or styling
       it is not ours to do. */
    'cf-turnstile': "Cloudflare's script renders the widget into this class",

    /* The landing block is never painted. #land is hidden on every route - AMV
       opens straight into a chat, signed in or not - and every element in the
       hero measures 0x0 in a real browser. It is kept for crawlers and text
       extractors, which read textContent and do not care about styles. */
    'hero-rd-eyebrow': 'in the landing block, which is never painted',
    'hero-rd-sub': 'in the landing block, which is never painted',
    'hero-rd-row': 'in the landing block, which is never painted',
    'hero-rd-strip': 'in the landing block, which is never painted',
    'hero-rd-stat': 'in the landing block, which is never painted',

    /* The element carries its own style="..." attribute. It IS styled - just
       not through a class - so the class here is a name, and naming a thing is
       allowed. Migrating these onto tokens is worth doing and is not this
       stage's business. */
    'mp-dot': 'styled by its own inline style attribute',
    'tt-failed': 'styled by its own inline style attribute',
    'wsc-chat': 'styled by its own inline style attribute',
    'sched-days': 'styled by its own inline style attribute',

    /* Grouping elements. Each sits inside an already-styled parent and holds
       children that carry the styling themselves, so the class is a name for a
       region rather than a description of how it looks. Verified one at a time:
       every one of these has a child whose class does have a rule. */
    'act-main': 'a grouping element whose children carry the styling',
    'adm-fb-main': 'a grouping element whose children carry the styling',
    'adm-fnl-row': 'a grouping element whose children carry the styling',
    'ai-retrying': 'a grouping element whose children carry the styling',
    'conn-body': 'a grouping element whose children carry the styling',
    'crew-results': 'a grouping element whose children carry the styling',
    'cw-pop-body': 'a grouping element whose children carry the styling',
    'cwp-foot': 'a grouping element whose children carry the styling',
    'golive': 'a grouping element whose children carry the styling',
    'ho-row-l': 'a grouping element whose children carry the styling',
    'jb-c': 'a grouping element whose children carry the styling',
    'mc-head-l': 'a grouping element whose children carry the styling',
    'mc-sched-mode-row': 'a grouping element whose children carry the styling',
    'mkt-seller-b': 'a grouping element whose children carry the styling',
    'pvw-mail': 'a grouping element whose children carry the styling',
    'pvw-sec': 'a grouping element whose children carry the styling',
    'pvw-skel-frame': 'a grouping element whose children carry the styling',
    'pvw-tl-b': 'a grouping element whose children carry the styling',
    'sess-txt': 'a grouping element whose children carry the styling',
    'site-l': 'a grouping element whose children carry the styling',
    'studio-hrow-b': 'a grouping element whose children carry the styling',
    'uni-ic': 'a grouping element whose children carry the styling',
    'upg-row-l': 'a grouping element whose children carry the styling',
  };
  for (const [k, why] of Object.entries(ALLOWED))
    if (!why || why.length < 12)
      throw new Error(`the allowance for .${k} has no real reason written against it`);

  /* PER ELEMENT, NOT PER CLASS - AND THIS IS THE DIFFERENCE BETWEEN A CHECK
     PEOPLE KEEP AND ONE THEY SWITCH OFF.

     Written per class, this failed on 26 further names, every one of them a
     second class sitting beside a styled one: `ss2 bill-txns`, `crew-page
     mc-page`, `hero hero-rd`, `lsec trust-sec`. Those elements ARE styled. The
     extra name is a hook somebody added and never used - untidy, harmless, and
     invisible to a person looking at the screen. Reporting 26 of those in order
     to find 3 real defects is how a check earns a reputation for crying wolf,
     and the one after that gets ignored too.

     So the unit is the ELEMENT: it fails when NOTHING on an element styles it.
     That is exactly the shape of all three defects this stage was written for -
     .gl-row/.gl-done, .pay-body, .ovr-bg/.ovr-card each stood alone - and it is
     the shape that a person actually sees.

     The honest cost: a modifier that was meant to add something to an
     already-styled element slips through. That is a smaller, quieter fault than
     an element with no styling at all, and it is the trade being made. */
  const bare = new Set();
  for (const m of src.matchAll(/class="([^"]*)"/g)) {
    const raw = m[1];
    /* Built at runtime. What it evaluates to is not knowable from here. */
    if (/['"`+${]/.test(raw)) continue;
    const toks = raw.split(/\s+/).filter(t => /^[a-zA-Z][\w-]*$/.test(t));
    if (!toks.length) continue;
    if (toks.some(t => defined.has(t) || queried.has(t) || ALLOWED[t])) continue;
    for (const t of toks) bare.add(t);
  }

  if (bare.size)
    throw new Error('these are written into a class attribute, have no rule in styles.css and are never read '
      + 'back by the code, so the element is named for a look nothing gives it: ' + [...bare].sort().join(', ')
      + '\n  Style it, use the class that already does the job, or add it to ALLOWED in check.mjs with a reason.');
});

/* ── A GUARD THAT IS ALWAYS FALSE IS A FEATURE THAT NEVER RAN ─────────────
   This exists because of LESSONS 297. checkOAuthCallback was deleted, its only
   call site was `try{ checkOAuthCallback(); }catch(e){}`, and the ReferenceError
   went into that bare catch - so every account connection silently threw away
   the authorization code while the syntax check, the build and all 327 suites
   stayed green. Nothing measured it, because nothing CAN: an error nobody can
   observe is indistinguishable from correct behaviour.

   The same scan, run once by hand, found two more:
     applyTheme  - guarded by typeof and never written, so the model tool that
                   switches to light mode saved the preference and left the
                   screen dark.
     confirmModal - guarded by typeof and never written, so three destructive
                   actions fell to their fallbacks, two of which did the thing
                   without asking at all.

   Three real defects from one regex, so it is a stage rather than an anecdote.
   It reads app.js because that is the whole client in one scope. */
/* THE OTHER HALF OF THE STAGE ABOVE (Nov 22). That one fails a class applied
   with no style; this one fails a style no class is applied to. Replaced
   screens left 348 rules for 153 classes nothing could ever use, shipped to
   every visitor. scripts/unused-styles.mjs says how a class is judged unused:
   its name appears in no code the browser runs and no code builds it from a
   prefix. Remove the rules, or name the class in its ALLOW list with why. */
step('No style is written for a class nothing applies', () => {
  const left = unusedStyles(ROOT);
  const bad = unbalancedSelectors(ROOT);
  if (bad.length) throw new Error(bad.length + ' selector(s) in styles.css whose brackets do not close - the browser reads on past them and drops the rules after:\n    ' + bad.slice(0, 10).join('\n    '));
  if (left.length) throw new Error(left.length + ' class(es) styled in styles.css that no code applies - remove their rules, or add each to ALLOW in scripts/unused-styles.mjs with the reason:\n    ' + left.slice(0, 40).join(' '));
});

step('No client reads a field the server does not send', () => {
  /* THREE BUGS IN ONE ROUND HAD THIS SHAPE, and none of them threw.

     `/v1/entitlement` answers `{ok, entitlement:{plan}, ...}` and two functions
     on the post-payment path read `ent.plan` off the whole response, so a
     customer who had just paid got no confirmation and the guard against faked
     unlocks never ran (LESSONS 364). `/auth/login` answers `{token,
     refreshToken, email, name}` and the reset flow read `d.user.name`, so a
     password reset renamed the account to the email prefix (LESSONS 365). And
     the sync `profile` slot was written by nobody and read by nobody (363).

     A missing property is `undefined`, and every one of these had a fallback
     ready to turn `undefined` into something plausible. Nothing throws, nothing
     logs, and the variable name always sounds right - so the only check that
     finds them is mechanical: take the route each AMV_API method calls, take
     the object literals its handler returns, and compare them to the fields the
     caller actually reads off the result.

     DELIBERATELY CONSERVATIVE. A handler that returns anything but an object
     literal - `json(await issueTokens(...))`, an Object.assign, a spread - has
     a shape this cannot see, and is skipped rather than guessed at. The read
     window stops at the next `await` assignment, because without that a Date
     declared four lines later was attributed to the response and `.getMonth`
     was reported as a missing field. False alarms are what get a stage
     deleted. */
  const be = readFileSync(R('amv-backend.js'), 'utf8');
  const app = clientSrc();

  const route = new Map();
  for (const m of be.matchAll(/case\s+'([^']+)':\s*return\s+([A-Za-z_$][\w$]*)\s*\(/g))
    if (!route.has(m[1])) route.set(m[1], m[2]);

  const bodyOf = (name) => {
    const i = be.search(new RegExp('async function ' + name.replace(/\$/g, '\\$') + '\\s*\\('));
    if (i < 0) return '';
    let d = 0, j = be.indexOf('{', i); const start = j;
    for (; j < be.length; j++) { const c = be[j]; if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
    return be.slice(start, j + 1);
  };
  const topKeys = (src) => {
    const keys = new Set();
    for (const m of src.matchAll(/\bjson\(\s*\{/g)) {
      let i = m.index + m[0].length - 1, d = 0, j = i;
      for (; j < src.length; j++) { const c = src[j]; if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
      const body = src.slice(i + 1, j);
      let dep = 0, cur = '', parts = [];
      for (const ch of body) {
        if ('{[('.includes(ch)) dep++; else if ('}])'.includes(ch)) dep--;
        if (ch === ',' && dep === 0) { parts.push(cur); cur = ''; } else cur += ch;
      }
      parts.push(cur);
      for (const p of parts) {
        const mm = p.match(/^\s*(?:\.\.\.)?\s*([A-Za-z_$][\w$]*)\s*:/) || p.match(/^\s*([A-Za-z_$][\w$]*)\s*$/);
        if (mm) keys.add(mm[1]);
      }
    }
    for (const _ of src.matchAll(/\bjson\(\s*([^{\s])/g)) keys.add('*');
    if (/\bjson\(\s*Object\.assign|\.\.\./.test(src)) keys.add('*');
    return keys;
  };

  const meth = new Map();
  for (const m of app.matchAll(/async\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
    const j = app.indexOf('{', m.index + m[0].length - 1);
    if (j < 0) continue;
    let d = 0, k = j;
    for (; k < app.length; k++) { const c = app[k]; if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
    const body = app.slice(j, k + 1);
    if (body.length > 2500) continue;
    const p = body.match(/_fetch\(\s*'([^']+)'/);
    if (p && /\.json\(\)/.test(body)) meth.set(m[1], p[1].split('?')[0]);
  }

  const UNIVERSAL = new Set(['error', 'ok', 'code', 'message', 'then', 'catch', 'length', 'map', 'forEach', 'filter', 'slice']);
  const bad = [];
  for (const m of app.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*await\s+AMV_API\.([A-Za-z_$][\w$]*)\(/g)) {
    const v = m[1], fn = m[2];
    const path = meth.get(fn); if (!path) continue;
    const h = route.get(path); if (!h) continue;
    const keys = topKeys(bodyOf(h));
    if (!keys.size || keys.has('*')) continue;
    let seg = app.slice(m.index + m[0].length, m.index + 900);
    const nxt = seg.search(/(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*await\b/);
    if (nxt > 0) seg = seg.slice(0, nxt);
    for (const f of new Set([...(v + seg).matchAll(new RegExp('\\b' + v + '\\.([A-Za-z_$][\\w$]*)', 'g'))].map(x => x[1]))) {
      if (UNIVERSAL.has(f) || keys.has(f)) continue;
      bad.push(fn + '() -> ' + path + ' (' + h + ') reads .' + f + ' | sends: ' + [...keys].join(', '));
    }
  }
  /* THROWN, not returned. A returned string is how this file marks a stage
     that did not RUN, and it prints a green tick with a note beside it - so
     the first version of this reported the real defect and the gate still said
     SHIPPABLE. A finding is a failure; only an absent stage is a note. */
  if (bad.length) {
    throw new Error('A client reads a field its endpoint never returns:\n  ' + bad.join('\n  '));
  }
});

step('The price of an engine is the same number in both places', () => {
  /* THE THIRD TIME THESE NUMBERS DISAGREED.

     Two tables hold the per-million-token rate of each engine. The Worker's
     ENGINES is the authority - the margin backstop spends against it, and a
     wrong figure there cuts a paying customer off early or late. The browser
     keeps its own copy so the usage view can show a running cost without a
     round trip.

     Every time the ladder has moved, one of them has been left behind. The
     Worker's own table was overstated once (a paying user cut off after
     burning two thirds of what their money covered); the browser's was
     overstated once (a conversation shown at two to three times its real
     cost); and when the paid floor changed engines the browser's stayed on the
     old rate, which would have UNDER-reported spend by half. That direction is
     the worse one: an overstatement makes somebody stop early, an
     understatement makes them believe they can afford what they cannot.

     Three wrongs is not a memory problem, it is a missing control. Both tables
     are read here and compared number for number.

     Read with comments stripped, so a comment quoting an old rate - and both
     tables have one - is not mistaken for the rate itself. */
  const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const worker = strip(readFileSync(join(ROOT, 'amv-backend.js'), 'utf8'));
  const client = strip(readFileSync(join(ROOT, 'src', 'app', '02-state.js'), 'utf8'));

  const engBlock = /const ENGINES = \{([\s\S]*?)\n\};/.exec(worker);
  if (!engBlock) return 'the engine table was not found, so nothing was compared';
  const server = {};
  for (const m of engBlock[1].matchAll(/'(amv-[a-z]+)':\s*\{[^}]*?inCost:\s*([\d.]+),\s*outCost:\s*([\d.]+)/g)) {
    server[m[1]] = { in: parseFloat(m[2]), out: parseFloat(m[3]) };
  }
  const priceBlock = /price:\s*\{([\s\S]*?)\n\s*\},/.exec(client);
  if (!priceBlock) return 'the browser price table was not found, so nothing was compared';
  const browser = {};
  for (const m of priceBlock[1].matchAll(/'([a-z-]+)':\s*\{\s*in:\s*([\d.]+),\s*out:\s*([\d.]+)/g)) {
    browser[m[1]] = { in: parseFloat(m[2]), out: parseFloat(m[3]) };
  }
  if (!Object.keys(server).length || !Object.keys(browser).length) {
    return 'one of the tables read as empty, so nothing was compared';
  }

  const bad = [];
  for (const [key, rate] of Object.entries(server)) {
    const b = browser[key];
    if (!b) { bad.push(`${key}: the browser has no price for it, so its usage is costed at zero`); continue; }
    if (b.in !== rate.in || b.out !== rate.out) {
      bad.push(`${key}: the worker bills ${rate.in}/${rate.out} and the browser shows ${b.in}/${b.out}`);
    }
  }
  /* `auto` is the router's own entry and names no engine, so it is not in the
     worker table. It stands for whatever the router picked, and the comment
     beside it says it is costed as the balanced engine - so that is what it
     has to equal, or the operator's spend view drifts for every routed call. */
  if (browser.auto && server['amv-core']) {
    const c = server['amv-core'];
    if (browser.auto.in !== c.in || browser.auto.out !== c.out) {
      bad.push(`auto: costed at ${browser.auto.in}/${browser.auto.out} but stands for the balanced engine at ${c.in}/${c.out}`);
    }
  }
  if (bad.length) {
    throw new Error('An engine costs one thing on the server and another in the browser:\n  ' + bad.join('\n  '));
  }
});

/* A TOP-LEVEL `let` IS NOT A PROPERTY OF `window`, AND READING IT AS ONE IS SILENT.

   This trap has now cost time five separate times in this repository, and four
   of the five left a comment behind explaining it to the next person - which is
   how you can tell a comment is not a control.

   The bundle is one classic script, so its top-level `let` and `const` live in
   the global lexical environment. Code in the same scope reaches them by name;
   `window.<name>` does NOT, and never will. There is no error either way: the
   read is `undefined`, the write creates an unrelated second variable, and
   whatever depended on it quietly stops happening.

     - `window.getCurConv = stub` - the stub was invisible and the chat meter
       measured the real, empty conversation every time.
     - `window.S && ...` as a wait predicate - waited out its whole timeout.
     - `window._GLOBAL_KEYS` - asked whether the set happens to be exposed,
       which is not the question, and answered no while the key was in it.
     - `if (Array.isArray(window._SESSIONS)) _SESSIONS.length = 0` - always
       false, so three sections of the starred-chats suite were resting on the
       list happening to be empty rather than on having emptied it.
     - `while (window._publicConfigInFlight)` - a wait for a race that looped
       zero times, written as the FIX for that race (LESSONS 371).

   Every one of them is a test that goes green while testing less than it says.
   That is the worst failure a test can have, so it is a stage.

   `var` is deliberately NOT flagged: a top-level `var` really does create a
   window property, so reading one that way is odd but correct. Comments and
   strings are stripped first, or the four comments above would be reported as
   the defect they warn about - the mistake the dead-guards stage is named for. */
/* NO CREDENTIAL IS COMMITTED. Every tracked file, for the shapes a real key
   has: a live payment key, a cloud access key, a source-host token, a chat
   bot token, a webhook signing secret, a private key WITH its body. A key in
   the history is a key published, whatever happens to the file after, so it is
   caught before the commit reaches main rather than found later.
   Test fixtures that only look like keys are not keys and are left alone: a
   private-key header with no key under it, and the cloud provider's own
   documented example key (it ends EXAMPLE). Anything else that matches is
   either a real key - rotate it, then remove it - or a fixture that should be
   made obviously fake. */
step('No credential is committed', () => {
  const PATTERNS = [
    ['live payment key', /\b[rs]k_live_[A-Za-z0-9]{20,}/],
    ['payment webhook secret', /\bwhsec_[A-Za-z0-9]{24,}/],
    ['cloud access key', /\bAKIA(?![0-9A-Z]{9}EXAMPLE)[0-9A-Z]{16}\b/],
    ['source-host token', /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,})/],
    ['chat bot token', /\bxox[bpas]-[0-9A-Za-z-]{20,}/],
    ['browser API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
    ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s*(?:\\n)?[A-Za-z0-9+/=\s]{200,}/],
  ];
  const files = execSync('git ls-files -z', { cwd: ROOT }).toString().split('\0').filter(Boolean);
  const found = [];
  for (const f of files) {
    let text;
    try { text = readFileSync(join(ROOT, f), 'utf8'); } catch (e) { continue; }
    if (text.includes('\0')) continue;                       // binary
    for (const [what, re] of PATTERNS) if (re.test(text)) found.push(f + ': ' + what);
  }
  if (found.length)
    throw new Error('Something shaped like a real credential is committed:\n    ' + found.join('\n    ')
      + '\n  If it is real, rotate it first - it is already published - then remove it. If it is a fixture, make it obviously fake.');
});

step('No window read reaches for a binding that is not on window', () => {
  /* STRINGS BLANKED, not just comments. The depth walk below counts braces, and
     `codeOnly` keeps string literals by default - so a `}` inside a sentence of
     prose in a string skews the depth and the walk starts reading nested code as
     top-level. Measured: it invented seven bindings named `not`, `real`,
     `never`, `do`, `and`, `or` and `so`, every one of them a word lifted out of
     an English sentence. None of those is a plausible read today, and a control
     that can report `window.not` is a control that will one day be wrong in
     public. Blanking strings removes all seven and misses nothing. */
  const src = codeOnly(clientSrc(), { blankStrings: true });

  /* Brace depth 0 in the concatenated bundle IS the global lexical
     environment, so the depth walk answers the question exactly rather than
     approximating it with "declared in column 1". */
  const lexical = new Set();
  let d = 0;
  const re = /[{}]|(?:^|[\n;])\s*(let|const)\s+/g;
  for (let m; (m = re.exec(src));) {
    if (m[0] === '{') { d++; continue; }
    if (m[0] === '}') { d--; continue; }
    if (d !== 0) continue;
    let i = re.lastIndex, dep = 0, buf = '';
    for (; i < src.length && buf.length < 4000; i++) {
      const c = src[i];
      if ('{[('.includes(c)) dep++;
      else if ('}])'.includes(c)) { if (dep === 0) break; dep--; }
      else if (c === ';' && dep === 0) break;
      buf += c;
    }
    let dep2 = 0, cur = '', parts = [];
    for (const c of buf) {
      if ('{[('.includes(c)) dep2++; else if ('}])'.includes(c)) dep2--;
      if (c === ',' && dep2 === 0) { parts.push(cur); cur = ''; } else cur += c;
    }
    parts.push(cur);
    /* A destructured part starts with `{` or `[` and is skipped rather than
       guessed at - it loses coverage, never correctness. */
    for (const p of parts) { const mm = p.match(/^\s*([A-Za-z_$][\w$]*)/); if (mm) lexical.add(mm[1]); }
  }
  /* Anything the bundle deliberately publishes is on window and is fine to
     read there - that is what `window._loadPublicConfig = _loadPublicConfig`
     beside the flag is for. */
  for (const m of src.matchAll(/window\.([A-Za-z0-9_$]+)\s*=/g)) lexical.delete(m[1]);
  for (const m of src.matchAll(/globalThis\.([A-Za-z0-9_$]+)\s*=/g)) lexical.delete(m[1]);

  const files = [];
  (function walk(dir) {
    for (const e of readdirSync(dir)) {
      /* `.build` holds generated copies of the bundles a suite imports, not
         tests - and once held 19GB of them, which this walk read in full. */
      if (e === '.build' || e === 'node_modules') continue;
      const f = join(dir, e);
      if (statSync(f).isDirectory()) walk(f);
      else if (f.endsWith('.mjs')) files.push(f);
    }
  })(R('tests'));
  for (const f of readdirSync(R('src/app'))) if (f.endsWith('.js')) files.push(R('src/app/' + f));

  /* RAW TEXT FIRST, `codeOnly` ONLY ON A FILE THAT MIGHT BE GUILTY.

     Stripping comments from all 601 test files is 300MB and 32 SECONDS - five
     times the whole fast loop, for a stage whose answer is almost always "no".
     A stage that slow is a stage somebody turns off, so the expensive parse is
     spent only on the handful of files whose raw text mentions one of these
     names after `window.` at all. The pre-filter can only over-select: every
     file it skips has no candidate to report even before comments are cut. */
  const bad = [];
  for (const f of files) {
    const raw = readFileSync(f, 'utf8');
    let maybe = false;
    for (const m of raw.matchAll(/window\.([A-Za-z_$][\w$]*)/g)) if (lexical.has(m[1])) { maybe = true; break; }
    if (!maybe) continue;
    const t = codeOnly(raw);
    for (const m of t.matchAll(/window\.([A-Za-z_$][\w$]*)/g)) {
      if (!lexical.has(m[1])) continue;
      bad.push(f.replace(ROOT + '/', '') + ':' + (t.slice(0, m.index).split('\n').length) +
               ' reads window.' + m[1] + ', which is a top-level binding and not a window property');
    }
  }
  if (bad.length) {
    throw new Error('A window read that can only ever be undefined:\n  ' + bad.join('\n  '));
  }
});

/* ── 7b. EVERY CAPABILITY THE WORKER HAS, ON THE SCREEN THAT LISTS THEM ─────

   The go-live readiness screen listed SIXTEEN capabilities. The Worker read
   forty-nine secret names. So thirty of the things this deployment can
   actually do - GitHub connect, every PayPal path, the three
   Stripe price ids, error reporting, product analytics, the audit stream,
   bank connections, the key without which a mailbox credential cannot be
   stored - were invisible on the one screen whose entire job is to name them.

   The damage is not the gaps, it is the SENTENCE at the top. "Core product is
   live, 2 optional capabilities are still off" reads as two things left to do.
   There were thirty-two, and among them were the three price ids without which
   the Payments row goes green and no plan can be bought.

   None of that happened by anyone deciding it. It happened one capability at a
   time, each added to the Worker by somebody who had no reason to think a
   screen elsewhere needed editing too. So the fix is not "add the missing
   thirty", it is this stage: a name the Worker READS with no row on the screen
   is a failure, and the next capability cannot be added without one.

   Comments and strings are stripped from _readinessReport before the check, so
   a comment explaining why something was removed cannot stand in for the row
   that was removed. */
step('Every secret the Worker reads has a row on the readiness screen', () => {
  const raw = readFileSync(R('amv-backend.js'), 'utf8');

  /* The four shapes a name is read in. The last two are indirect and were the
     ones preflight missed for months: a provider registry naming its own env
     vars as data, and the presence check the readiness screen itself uses. */
  const used = new Set();
  for (const m of raw.matchAll(/env\.([A-Z][A-Z0-9_]+)/g)) used.add(m[1]);
  for (const m of raw.matchAll(/env\['([A-Z][A-Z0-9_]+)'\]/g)) used.add(m[1]);
  for (const m of raw.matchAll(/_has\(env,\s*'([A-Z][A-Z0-9_]+)'/g)) used.add(m[1]);
  for (const m of raw.matchAll(/(?:idEnv|secretEnv)\s*:\s*'([A-Z][A-Z0-9_]+)'/g)) used.add(m[1]);

  /* THE NEGATIVE CONTROL (LESSONS 294). If the four patterns above stop
     matching - a refactor to a config object, say - every name vanishes and
     this stage passes on an empty set, which is the failure mode that looks
     exactly like success. */
  if (used.size < 40)
    throw new Error(`the env scan found only ${used.size} names in amv-backend.js, which cannot be right - `
      + 'the scanner is broken, not the code.');

  /* The signature may grow (it takes what was observed at run time too); the
     function is found by its name, not by its exact parameter list. */
  const _rm = /function _readinessReport\(env[^)]*\) \{/.exec(raw);
  const start = _rm ? _rm.index : -1;
  if (start < 0) throw new Error('_readinessReport is gone from amv-backend.js - the readiness screen has no source.');
  const end = raw.indexOf('\n}\n', start);
  const report = codeOnly(raw.slice(start, end === -1 ? undefined : end));

  const missing = [...used].filter(n => !new RegExp('\\b' + n + '\\b').test(report)).sort();
  if (missing.length)
    throw new Error(
      `${missing.length} name(s) the Worker reads have no row on the go-live readiness screen:\n    `
      + missing.join('\n    ')
      + '\n  Add a row to _readinessReport (or, for a knob with a working default, an entry in its `tuning` list)'
      + '\n  so the operator can see the capability exists before a customer finds it missing.');

  /* And every row landed under a real heading. A row whose id is absent from
     the GROUPS map falls into 'Other', which renders - so it would never be
     noticed - but sits under a heading that tells the operator nothing. */
  const ids = [...report.matchAll(/\{\s*id:\s*'([A-Za-z0-9_]+)'/g)].map(m => m[1]);
  const gStart = report.indexOf('const GROUPS = {');
  const grouped = report.slice(gStart, report.indexOf('};', gStart));
  const storageIds = ['kv', 'd1', 'counter', 'render'];
  const tuningIds = ['spendCap', 'writeCap', 'modelUrl', 'appOrigin', 'analyticsHost', 'financeHost', 'financeCountries'];
  const ungrouped = ids.filter(i => !storageIds.includes(i) && !tuningIds.includes(i)
    && !new RegExp('\\b' + i + '\\s*:').test(grouped));
  if (ungrouped.length)
    throw new Error(`readiness row(s) with no group, so they render under "Other": ${ungrouped.join(', ')}`);
});

/* ── 7c. A REMOVED FEATURE STAYS REMOVED IN EVERY LANGUAGE ──────────────────

   Image and video generation were taken out of AMV end to end, and the English
   copy was cleaned up when they went. The TRANSLATIONS were not. The language
   setting told every Spanish, French, German, Portuguese, Chinese, Japanese
   and Arabic speaker that their choice would apply to "chat replies, images,
   video and 3D models" - promising two capabilities the product does not have,
   to exactly the people least able to check the English.

   It survived because a grep for the English words cannot see them, and a grep
   for the foreign words cannot see them either: this file stores non-ASCII as
   \uXXXX escapes, so a search for the literal characters matches nothing. That
   is not a hypothetical - it is how the first fix in this session appeared to
   pass while three languages were still wrong. The escapes are decoded here
   before anything is matched, for that exact reason. */
step('No translated string promises a feature AMV removed', () => {
  /* COMMENTS STRIPPED FIRST, and this repo already has a suite named after
     why: a check that reads prose as code reports a correct repair as the
     defect it repaired. The comment above the dictionary EXPLAINS that image
     and video were removed, and the first run of this stage flagged that
     sentence as a promise to restore them. Strings are kept, because the
     strings are the thing being checked. */
  const raw = codeOnly(readFileSync(R('src/app/04-i18n.js'), 'utf8'));
  /* Decoded, or this check is the same blind grep that missed it. */
  const dec = raw.replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));

  /* NEGATIVE CONTROL: if the decode silently stops working, every pattern
     below matches nothing and this passes on an empty read. */
  if (!/[^\x00-\x7F]/.test(dec))
    throw new Error('the \\u decode produced no non-ASCII at all, so this stage checked nothing - '
      + 'the scanner is broken, not the copy.');

  /* The words for "image" and "video" in the languages AMV ships, and the
     English. Matched only where the sentence is about what AMV GENERATES -
     reading an uploaded image is a real capability and must not be flagged. */
  const WORDS = ['images', 'imágenes', 'imagens', 'Bilder', '图像', '图片', '画像',
                 'изображения', 'الصور', 'video', 'vídeo', 'vidéo', 'vidéos',
                 '视频', '動画', 'видео', 'الفيديو'];
  const GENERATES = /genera|génér|generier|生成|ينشئ/gi;

  /* PROXIMITY, NOT THE LINE. The first version of this matched per line and
     reported "Remove photo" -> the Arabic for "remove the photo" - because the
     whole translation dictionary is ONE 10,000-character line, so a single
     "generates" anywhere on it made every image word on it an offender. A
     check that reports a correct label as a broken promise is one somebody
     switches off. The words have to be in the same SENTENCE to mean anything,
     so the window is 120 characters. */
  const offenders = [];
  dec.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(GENERATES)) {
      const near = line.slice(Math.max(0, m.index - 120), m.index + 120);
      const hit = WORDS.filter(w => near.includes(w));
      if (hit.length) {
        offenders.push(`  line ${i + 1}: "${near.trim().slice(0, 70)}" promises ${[...new Set(hit)].join(', ')}`);
        break;
      }
    }
  });
  if (offenders.length)
    throw new Error('translated copy still promises image or video generation, which AMV removed:\n'
      + offenders.join('\n')
      + '\n  Fix the translation, not just the English - a speaker of that language sees only this.');
});

/* ── 7d. EVERY ON-SCREEN STRING IN THE CODE HAS A TRANSLATION ──────────────

   every-word-is-in-your-language reads the screens it can open, and its
   baseline was empty - and 563 strings in the code still had no entry in any
   language pack. They were on screens that suite never reaches: a toast after
   a failed save, the plugin form, a shared project's conflict, a payment
   confirmation, the files AMV refuses to attach. T() falls back to the English
   when the pack has no key, so every one of them shipped in English to every
   other language and nothing said so.

   A screen walk can only see what it visits; the code holds every string. So
   this reads every literal T('...') in the page and in each file it fetches on
   first use (the copies in public/, which is exactly what a visitor gets) and
   requires the key in the Spanish pack. Spanish stands for all seventeen: the
   build refuses an entry that lacks any of them. */
step('Every on-screen string in the code has a translation', () => {
  const es = JSON.parse(readFileSync(R('i18n/es.json'), 'utf8'));
  /* app.<hash>.js is app.js minified (build.mjs step 3): read once, as app.js. */
  const files = ['app.js', ...readdirSync(R('public')).filter(f => f.endsWith('.js') && !/^app\.[a-f0-9]{12}\.js$/.test(f)).map(f => 'public/' + f)];
  /* T('...'), and the two that take a sentence with names in it: _tf('... {0}', x)
     and _en('... {0}', x), whose pattern is the key (Dec 22 - both were invisible here). */
  const CALL = /(?<![\w$.])(?:T\(\s*(['"])((?:\\.|(?!\1)[^\\\n])*)\1\s*\)|_(?:tf|en)\(\s*(['"])((?:\\.|(?!\3)[^\\\n])*)\3\s*,)/g;
  const unescape = s => s.replace(/\\u\{([0-9a-fA-F]+)\}/g, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n').replace(/\\(['"\\])/g, '$1');
  let seen = 0;
  const missing = new Map();
  for (const f of files) {
    for (const m of readFileSync(R(f), 'utf8').matchAll(CALL)) {
      const key = unescape(m[2] ?? m[4]);
      if (!/[A-Za-z]{2}/.test(key)) continue;
      seen++;
      if (!Object.prototype.hasOwnProperty.call(es, key) && !missing.has(key)) missing.set(key, f);
    }
  }
  /* ONE OF TWO SENTENCES (Dec 25). `T(on ? 'This' : 'That')` is as much a call as T('This'), and it was
     not read: a sentence chosen on the spot could ship in English. Every literal that is an answer of the
     choice - after its ? or its : - must be there. */
  for (const f of files) {
    const src = readFileSync(R(f), 'utf8');
    for (const m of src.matchAll(/(?<![\w$.])T\((?!\s*['"])/g)) {
      let depth = 1, box = 0, i = m.index + m[0].length, out = '', q = '';
      for (; i < src.length && depth && i - m.index < 1500; i++) {
        const c = src[i];
        if (q) { if (c === '\\') { out += c + (src[++i] || ''); continue; } if (c === q) q = ''; }
        else if (c === '\'' || c === '"') q = c; else if (c === '(') depth++; else if (c === ')') depth--;
        if (!q && c === '[') box++;
        if (depth && !box) out += c;
        if (!q && c === ']') box--;
      }
      for (const x of out.matchAll(/[?:]\s*'((?:\\.|[^'\\\n])+)'\s*(?=:|$)/g)) {
        const key = unescape(x[1]);
        if (!/[A-Za-z]{2}/.test(key)) continue;
        seen++;
        if (!Object.prototype.hasOwnProperty.call(es, key) && !missing.has(key)) missing.set(key, f);
      }
    }
  }
  /* STRINGS THAT REACH T() THROUGH A TABLE. The scan above reads literal
     calls, and a title held in a table is translated as T(row[0]) - which it
     cannot see. The country catalogue shipped thirty-three such strings with
     no translation and this stage said nothing; they were found by hand.
     Each table is named here with where its on-screen string sits, and a
     table that yields nothing is a broken pattern, not a clean file. */
  const TABLES = [
    ['src/country/country-catalog.js', /const CC_KINDS = \{[\s\S]*?\n\};/, /\[\s*'[^']*'\s*,\s*'((?:\\.|[^'\\])+)'\s*\]/g, 20],
    /* The country's tasks, each once and naming no company (Nov 28): every
       title is on screen in the person's language. */
    ['src/country/country-catalog.js', /const CC_LEADS = \[[\s\S]*?\n\];/, /\[\s*"[^"]*",\s*"((?:\\.|[^"\\])+)"/g, 90],
    ['src/country/country-catalog.js', /const CC_CREW = \{[\s\S]*?\n\};/, /\[\s*'((?:\\.|[^'\\])+)'\s*,\s*'/g, 20],
    /* What no screen walk shows, because it needs something to go wrong or a chat with nothing in it
       (Dec 25): the five payment notices, the words the file picker's own window is given, the ready
       prompts, and the five ways to start a chat - whose words go into the box, so they are the reader's. */
    ['src/app/08-admin-fraud.js', /const _BILL_SAID = \{[\s\S]*?\};/, /:\s*'((?:\\.|[^'\\])+)'/g, 5],
    ['src/app/13-integrations.js', /const _PICK_SAYS = \[[\s\S]*?\];/, /'((?:\\.|[^'\\])+)'/g, 9],
    ['src/app/02-state.js', /function getDefaultPrompts\(\)[\s\S]*?\n\}/, /text:\s*'((?:\\.|[^'\\])+)'/g, 10],
    ['src/app/05-ui-blocks.js', /_chip\('advice'[\s\S]*?_chip\('automate'[^\n]*/, /_chip\('\w+','[^']*','((?:\\.|[^'\\])+)'\)/g, 5],
    /* TASK_BY_FACT left with the advice and find-out groups (Nov 15, the
       owner: Tasks is the country's own tasks and nothing else). */
  ];
  for (const [f, block, each, least] of TABLES) {
    const src = readFileSync(R(f), 'utf8'), m = block.exec(src);
    const keys = m ? [...m[0].matchAll(each)].map(x => unescape(x[1])) : [];
    if (keys.length < least)
      throw new Error(`${f}: only ${keys.length} table string(s) found where at least ${least} are expected - the table moved or the pattern broke.`);
    for (const key of keys) { seen++; if (!Object.prototype.hasOwnProperty.call(es, key) && !missing.has(key)) missing.set(key, f); }
  }
  /* NEGATIVE CONTROL: a pattern that silently stops matching passes on an
     empty read. There are over a thousand literal calls today. */
  if (seen < 800)
    throw new Error(`only ${seen} literal T() call(s) were found, so this stage checked almost nothing - `
      + 'the scanner is broken, not the copy.');
  if (missing.size)
    throw new Error(`${missing.size} on-screen string(s) have no translation, so every other language sees English:\n`
      + [...missing].slice(0, 25).map(([k, f]) => `    ${f}: ${JSON.stringify(k)}`).join('\n')
      + (missing.size > 25 ? `\n    … and ${missing.size - 25} more` : '')
      + '\n  Add each to a dictionary in src/i18n/ with all seventeen languages, then rebuild.');
});

/* ── 7e. WHAT IS BUILT IS WRITTEN DOWN ONCE, AND NO DOC CALLS IT "NEXT" ─────

   The October 19 audit read docs/ROADMAP.md: "Next sources: calendar changes,
   a web page changing" - and both were already built and tested. Prose about
   what exists goes stale at the speed the code moves, and a stale "not yet" is
   read as a gap by everybody planning the next step.

   docs/capabilities.json is the one list. For every entry marked built, each
   named symbol must be in its file and each test must exist - so the list
   cannot claim more than the repository holds. And no "Next", "Not yet" or
   "Still open" paragraph in the docs may name a built capability by any of the
   phrases it is known by - so the prose cannot claim less. */
step('Every capability is built where this says, and no doc calls it next', () => {
  const reg = JSON.parse(readFileSync(R('docs/capabilities.json'), 'utf8')).capabilities;
  const problems = [];
  const built = reg.filter(c => c.status === 'built');
  if (built.length < 10) throw new Error(`only ${built.length} built capabilities are listed - the registry was emptied, not the product.`);
  for (const c of reg) {
    if (!['built', 'next'].includes(c.status)) problems.push(`${c.id}: status "${c.status}" is neither built nor next`);
    if (c.status !== 'built') continue;
    if (!(c.code || []).length || !(c.tests || []).length) { problems.push(`${c.id}: built, but names no code or no test`); continue; }
    for (const [file, sym] of c.code) {
      if (!sym) problems.push(`${c.id}: ${file} is named with no symbol to look for`);
      else if (!existsSync(R(file))) problems.push(`${c.id}: ${file} does not exist`);
      else if (!readFileSync(R(file), 'utf8').includes(sym)) problems.push(`${c.id}: ${file} has no "${sym}"`);
    }
    for (const t of c.tests) if (!existsSync(R(t))) problems.push(`${c.id}: test ${t} does not exist`);
  }
  /* The prose: every Markdown file a planner reads. LESSONS.md is history -
     it says what was missing at the time, and that stays true. */
  const docs = [...readdirSync(R('docs')).filter(f => f.endsWith('.md')).map(f => 'docs/' + f),
                ...readdirSync(ROOT).filter(f => f.endsWith('.md') && f !== 'LESSONS.md')];
  const NEXT = /^\s*[*_-]*\s*\**(next( sources| step)?|not yet|still open|genuinely still open)\b/i;
  for (const d of docs) {
    const lines = readFileSync(R(d), 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!NEXT.test(lines[i])) continue;
      /* The paragraph that follows the marker, minus any line that says it
         is done - "Starting in about a minute (done)" is a report, not a plan. */
      const para = [];
      for (let j = i; j < lines.length && (j === i || lines[j].trim()); j++)
        if (!/\bdone\b/i.test(lines[j])) para.push(lines[j]);
      const text = para.join(' ').toLowerCase().replace(/\s+/g, ' ');
      for (const c of built) for (const s of c.says || [])
        if (text.includes(s.toLowerCase())) problems.push(`${d}:${i + 1} lists "${s}" as not done, but ${c.id} is built`);
    }
  }
  if (problems.length)
    throw new Error('the capability record and the repository disagree:\n    ' + problems.join('\n    ')
      + '\n  Fix docs/capabilities.json when a capability ships or moves, and the prose that still calls it next.');
});

step('No guard names a function that does not exist', () => {
  /* COMMENTS AND STRINGS STRIPPED FIRST, and this is not a detail.

     The first version of this read app.js whole and reported `applyTheme` -
     which had just been FIXED, and whose only remaining mention was the comment
     explaining the fix. A check that reads prose as code reports a correct
     repair as the defect it repaired, and there is already a suite in this
     repo named after that exact mistake. */
  const src = codeOnly(clientSrc());

  const defined = new Set();
  for (const m of src.matchAll(/\n\s*(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/g)) defined.add(m[1]);
  /* After a newline OR a semicolon OR an opening brace. Anchored on `\n` alone
     this missed `let tries=0; const poll=()=>{...}` - a second declaration on
     the same line - and reported `poll` as a function that does not exist. */
  for (const m of src.matchAll(/(?:^|[\n;{(,])\s*(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=/g)) defined.add(m[1]);
  for (const m of src.matchAll(/window\.([A-Za-z0-9_$]+)\s*=/g)) defined.add(m[1]);
  /* Object-literal and class methods, and accessors: `_save(){`, `async run(`,
     `get cookieAuth(`. AMV_API alone is a hundred of these, and without them
     every call to one reads as a missing function. */
  for (const m of src.matchAll(/(?:^|[,{;\n])\s*(?:async\s+|get\s+|set\s+|\*\s*)?([A-Za-z_$][\w$]*)\s*\([^()]{0,200}\)\s*\{/g))
    defined.add(m[1]);
  /* PARAMETERS COUNT AS DEFINED. A helper that takes a callback and guards it
     with `typeof onConfirm === 'function'` is doing exactly the right thing -
     the argument is optional and may not be passed. Without this the check
     reports every such helper, which is the way a useful check gets switched
     off. Both shapes: a parameter list, and an arrow's. */
  for (const m of src.matchAll(/(?:function\s*[A-Za-z0-9_$]*\s*|\b)\(([^()]{0,300}?)\)\s*(?:\{|=>)/g))
    for (const part of m[1].split(','))
      { const n = part.trim().split(/[\s=:.[\]]/)[0]; if (/^[A-Za-z_$][\w$]*$/.test(n)) defined.add(n); }

  /* THE NEGATIVE CONTROL (LESSONS 294). If the patterns above stop matching,
     every name reads as undefined and this stage fails on everything - or, if
     it were written the other way round, passes on everything. Named, so the
     failure says "the scanner broke" rather than "the code is wrong". */
  if (defined.size < 500)
    throw new Error(`the definition scan found only ${defined.size} names in app.js, which cannot be right - `
      + 'the scanner is broken, not the code.');

  /* Things the browser provides, or that a page may legitimately ask about
     because they are not everywhere. A guard on one of these is doing its job:
     the point of the check is a guard on a name that was OURS and is gone. */
  /* NAMES THIS SCANNER MUST NOT MISTAKE FOR MISSING FUNCTIONS.

     The first version of this reported twenty-one, every one of them a false
     positive, which is worse than reporting none: a check that cries wolf gets
     switched off, and then the one real finding goes with it. They fell into
     four groups and each needed a different fix.

     Language keywords - `if (`, `for (`, `catch (`, `async (` all look exactly
     like a call. */
  const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'typeof',
    'function', 'new', 'await', 'try', 'do', 'else', 'delete', 'void', 'in', 'of', 'yield',
    'throw', 'async', 'case', 'get', 'set', 'this', 'super']);

  /* Things the platform provides. Node has most of them, so ask rather than
     keep a list that goes stale; the rest are browser-only or optional. */
  const PROVIDED = new Set(['alert', 'confirm', 'prompt', 'requestIdleCallback',
    'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia', 'IntersectionObserver',
    'ResizeObserver', 'MutationObserver', 'showOpenFilePicker', 'BarcodeDetector',
    'SpeechRecognition', 'webkitSpeechRecognition', 'IdleDetector', 'ClipboardItem',
    'FileReader', 'Image', 'Audio', 'Notification', 'getComputedStyle', 'scrollTo',
    'open', 'print', 'postMessage', 'btoa', 'atob', 'getSelection']);
  const isPlatform = (n) => {
    if (PROVIDED.has(n)) return true;
    try { return typeof globalThis[n] !== 'undefined'; } catch (e) { return false; }
  };

  const dead = [...new Set([...src.matchAll(/typeof\s+([A-Za-z_$][\w$]*)\s*===?\s*['"]function['"]/g)]
    .map(m => m[1])
    .filter(n => !defined.has(n) && !isPlatform(n)))];

  if (dead.length)
    throw new Error('these are guarded by `typeof X === "function"` and are defined nowhere, so the guard is '
      + 'permanently false and whatever it protects never runs: ' + dead.join(', ')
      + '. Write the function, or take the branch out - a guard that cannot pass is not a fallback.');

  /* AND THE SHAPE THAT ACTUALLY SHIPPED, which the rule above would have
     missed. checkOAuthCallback had no typeof guard at all - it was called
     plainly, inside `try{ ... }catch(e){}`. Deleting it turned every account
     connection into a silent no-op, and a bare catch is precisely what stops
     that being visible: a ReferenceError goes in and nothing comes out.

     So: a call inside a catch that swallows must name something that exists.
     A catch that DOES something with the error is not covered here - if it
     logs or reports, the failure is observable and this check has no business
     objecting. It is the silent ones that can hide a deletion. */
  /* THE 400-CHARACTER WINDOW THAT LET ONE THROUGH.

     This matched `try{ ... }catch(e){}` with the body capped at 400
     characters, and a fixed character window is wrong in both directions -
     the same mistake tests/lib/source.mjs was written to stop making. A
     `try` whose body opens with a long message string pushes everything
     after it past the cap, so the call is never examined.

     That is not hypothetical: `saveConvs()` sat 350 characters into such a
     block on the handoff-resume path, defined nowhere, throwing a
     ReferenceError into the empty catch beside it - so the message AMV drew
     when it carried your context over was never saved, and reloading lost
     it. This check existed to catch exactly that and could not see it.

     So the body is found by matching braces from the `try` rather than by
     counting characters. `src` has already had its comments and strings
     stripped, which is what makes brace counting reliable here - a brace
     inside a string is the reason this would otherwise be the wrong tool. */
  const swallowed = new Map();
  /* STRINGS BLANKED, WHICH THE BRACE MATCHING BELOW DEPENDS ON.

     `codeOnly` keeps string literals on purpose - most callers are looking for
     one - and here they are noise that reads as code: `Handoffs (` and
     `hyphen ( - )`, sitting in ordinary prose inside a message, match "a call"
     exactly as well as a call does. Widening the search without this reported
     four names, every one of them a word in a sentence.

     Done by the scanner rather than by a second pass over its output, because
     the second pass is the thing that goes wrong: a regex literal containing a
     quote starts a string that never ends, and from there it eats real code.
     That was tried here and it silently swallowed the very call this widening
     exists to catch. */
  const noStrings = codeOnly(clientSrc(), { blankStrings: true });
  const bodyAfter = (from) => {
    let depth = 0;
    for (let i = from; i < noStrings.length; i++) {
      const ch = noStrings[i];
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) return { body: noStrings.slice(from + 1, i), end: i }; }
    }
    return null;
  };
  for (const m of noStrings.matchAll(/\btry\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const found = bodyAfter(open);
    if (!found) continue;
    /* Only the ones that swallow. A catch that logs or reports makes the
       failure observable, and this rule has no business objecting to it. */
    if (!/^\s*catch\s*\([A-Za-z0-9_$]*\)\s*\{\s*\}/.test(noStrings.slice(found.end + 1))) continue;
    for (const c of found.body.matchAll(/(?:^|[^.\w$'"`])([A-Za-z_$][\w$]*)\s*\(/g)) {
      const n = c[1];
      if (KEYWORDS.has(n) || defined.has(n) || isPlatform(n)) continue;
      swallowed.set(n, (swallowed.get(n) || 0) + 1);
    }
  }
  if (swallowed.size)
    throw new Error('these are CALLED inside a try/catch that swallows the error, and are defined nowhere - '
      + 'so the call throws a ReferenceError into an empty catch and whatever it was supposed to do silently '
      + 'does not happen: ' + [...swallowed.keys()].join(', ')
      + '. This is LESSONS 297: it is how a deleted feature ships through every gate.');
});

/* ── 4a-bis. A store nothing writes ────────────────────────────────────────
   LESSONS 435. `_autoConnected` answered "is Google connected?" from `goauth:`
   - the record `googleOAuthExchange` used to write. That route was DELETED
   when Connected accounts replaced it, and nothing has written `goauth:`
   since, so the answer was false for every account in existence and every
   calendar and mailbox job in the catalogue told people to connect an account
   they had already connected.

   A wrong "no" from a permission check does not look like a bug. It looks like
   the product working, so it survived a deletion, a replacement and every
   suite here. What makes it findable mechanically is the shape: a KV kind that
   is READ and never WRITTEN is a drawer somebody emptied and nobody stopped
   opening. */
step('No screen loaded later replaces a function the page already has', () => {
  /* LESSONS 647. A screen fetched on first use (crew-view.js, the country
     catalogue, ...) runs as a classic script in the page's own global scope.
     A top-level `let` or `const` that repeats one of the page's throws, loudly.
     A FUNCTION that repeats one does not: the later declaration silently
     replaces the page's, everywhere, from the moment the screen loads. That is
     how a Crew card helper named `_cxCard` replaced the card the connector
     directory drew, and nothing failed - the directory just showed Crew cards.

     The view stubs are the one deliberate case: the page defines
     render<X>View to fetch its screen, and the screen's own render<X>View
     replaces the stub on purpose. */
  const ALLOWED = new Set(['renderCodeView', 'renderCrewView', 'renderTasksView', 'renderIntegrationsView', 'renderHandoffView', 'renderHandoffInbox', 'renderBillingView', 'renderUpgradeView', 'renderPlansView', 'renderPromptsView', 'createPromptModal', 'renderDashboard', 'createWorkspaceModal', '_renderEmbedView', 'openPlanCompare', 'openCustomPlan', 'renderHelpView', 'openTerms', 'openPrivacy', 'openAccessibility', 'openUsage', 'openJobHunt', 'openJobBoards', 'openHandoffManager', '_exportUserData', 'renderMarketView']);
  const top = (t) => new Set([...codeOnly(t, { blankStrings: true }).matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/gm)].map(m => m[1]));
  const page = top(readFileSync(R('app.js'), 'utf8'));
  const build = readFileSync(R('build.mjs'), 'utf8');
  const lazy = [...new Set([...build.matchAll(/readFileSync\('(src\/(?!app\/|worker\/)[^']+\.js)'\)/g)].map(m => m[1]))];
  if (lazy.length < 15) throw new Error('only ' + lazy.length + ' lazily loaded screens found in build.mjs - the pattern broke, not the code');
  const hits = [];
  for (const f of lazy) {
    const dup = [...top(readFileSync(R(f), 'utf8'))].filter(n => page.has(n) && !ALLOWED.has(n));
    if (dup.length) hits.push(f + ': ' + dup.join(', '));
  }
  if (hits.length) throw new Error('A screen fetched later declares a function the page already defines, and would silently replace it:\n    '
    + hits.join('\n    ') + '\n  Rename the screen’s function (a prefix of its own, as crew-view.js uses _cj), or, for a deliberate stub, add it to ALLOWED here.');
});

step('No decision is read out of a store nothing writes', () => {
  const src = codeOnly(readFileSync(R('amv-backend.js'), 'utf8'));

  /* Only strings already PROVEN to be KV kinds - each appears at least once in
     a position where this codebase names a kind. Inferring kinds from bare
     string literals would flag half the file. */
  const KIND_POS = /(?:DB\.(?:get|getStrict|put|putIfRev|del)|_with(?:Kind|KV|Record))\(\s*env\s*,\s*'([a-z][a-z0-9_]*)'/g;
  /* Every shape that WRITES one. Missing one of these is how this stage would
     cry wolf, and a stage that cries wolf is a stage somebody deletes - `data`
     is written only through `putIfRev`, and the first draft of this reported
     it. The fixed-kind helpers are listed because their kind is inside the
     helper rather than at the call site. */
  const WRITE_POS = /(?:DB\.(?:put|putIfRev)|_with(?:Kind|KV|Record))\(\s*env\s*,\s*'([a-z][a-z0-9_]*)'/g;
  const FIXED_KIND_WRITERS = { _withAcct: ['acct'], _withAuto: ['auto'], _withEnt: ['ent', 'fam'],
                               _withFam: ['fam'], _withTeam: ['fam', 'team'], _withWallet: ['wmut'] };

  const kinds = new Set(); const written = new Set();
  for (const m of src.matchAll(KIND_POS)) kinds.add(m[1]);
  for (const m of src.matchAll(WRITE_POS)) written.add(m[1]);
  for (const [fn, ks] of Object.entries(FIXED_KIND_WRITERS))
    if (new RegExp('\\b' + fn + '\\(').test(src)) ks.forEach(k => written.add(k));

  /* THE NEGATIVE CONTROL (LESSONS 294). If the patterns stop matching, every
     kind reads as never-written and this fails on everything - or the reverse.
     Named, so a broken scanner says so instead of blaming the code. */
  if (kinds.size < 20 || written.size < 20)
    throw new Error(`the kind scan found ${kinds.size} kinds and ${written.size} writers, which cannot be right - `
      + 'the scanner is broken, not the code.');

  /* Read but never written, and allowed to be - each with the reason AND the
     only functions permitted to read it.

     EXCUSING THE KIND WOULD HAVE EXCUSED THE DEFECT. The first draft of this
     stage listed `goauth` and passed, which means the exact bug it was written
     for would have sailed through it. `goauth` is legitimately read in ONE
     place - erasure, revoking a refresh token left on an old account, which is
     a cleanup and not a decision. `_autoConnected` reading it to answer "is
     Google connected?" is the defect. Same kind, same store, different reader:
     so the allowance is per reader, and any other function touching it fails
     here. */
  const ALLOWED = {
    /* The two lists purchases were kept in until Build 17 (B17-003/007/008):
       each purchase now writes its own index key (buyix:). These are read
       only to show, export and erase what was written before that, never to
       decide anything, and go once no account holds one. */
    buyholds: { readers: ['_buyHoldIds'],
      reason: 'legacy index of purchase holds from before Build 17, read alongside buyix: so old purchases are still listed, exported and erased.' },
    buys: { readers: ['spendBuys'],
      reason: 'legacy receipt list from before Build 17, read alongside the settled holds so old receipts still show.' },
    goauth: { readers: ['_eraseAccount'],
      reason: 'retired with googleOAuthExchange. Erasure still revokes a refresh token left behind on an '
            + 'old account - a cleanup, not a decision. Nothing may answer a capability question from it '
            + '(LESSONS 435).' },
  };

  const orphans = [...kinds].filter(k => !written.has(k)).sort();
  const unexpected = orphans.filter(k => !ALLOWED[k]);

  /* WHO reads an excused kind. Any read shape, including the local `get(kind)`
     aliases a function defines for itself - `_autoConnected` read it that way,
     so a check that only understood `DB.get(env, ...)` would have missed it. */
  for (const [kind, rule] of Object.entries(ALLOWED)) {
    if (!orphans.includes(kind)) continue;
    const seen = new Set();
    for (const m of src.matchAll(new RegExp("(?:get|getStrict|del)\\(\\s*(?:env\\s*,\\s*)?'" + kind + "'", 'g'))) {
      const head = src.slice(0, m.index);
      const fns = [...head.matchAll(/\n(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/g)];
      seen.add(fns.length ? fns[fns.length - 1][1] : '(top level)');
    }
    const strangers = [...seen].filter(f => !rule.readers.includes(f));
    if (strangers.length)
      throw new Error(`'${kind}' is a store nothing writes, excused only for ${rule.readers.join(', ')}. `
        + `It is now also read in: ${strangers.join(', ')}. ${rule.reason} `
        + 'Whatever those read, they read out of an empty drawer.');
  }
  if (unexpected.length)
    throw new Error('these KV kinds are read and never written, so whatever reads them answers from an empty '
      + 'drawer: ' + unexpected.join(', ')
      + '. Either the writer was deleted and its readers were left behind (LESSONS 435 - a permission check '
      + 'that answers "no" for everybody looks exactly like the product working), or the read is dead. '
      + 'Delete the reader, point it at the record that IS written, or add it to ALLOWED with a reason.');

  /* And the allowlist may not go stale in the other direction: an entry that
     is no longer an orphan is an excuse for a problem that is gone. */
  const stale = Object.keys(ALLOWED).filter(k => !orphans.includes(k));
  if (stale.length)
    throw new Error('these are excused as read-but-never-written and are no longer that: ' + stale.join(', ')
      + '. Take them out of ALLOWED, or the next real one hides behind a stale excuse.');
});

/* NO MONEY OR PERMISSION WRITE IS SWALLOWED SILENTLY (Oct 26 audit #37).

   The Worker has a few hundred empty catches, and most are right: a page-view
   count, a cleanup, a statistic. What must never sit in one is a write that
   moves money or permission - a refund, a spend record, a cost settlement, a
   revocation - because when it fails the person is charged for nothing, passes
   a limit they set, or keeps a session that should have ended, and nothing
   says so. Seventeen did; each now reports through _writeFailed, or carries a
   "best-effort:" note saying why it may be quiet. A bare empty catch around
   one of these writes fails here. */
step('No money or permission write is swallowed silently', () => {
  const CRIT = /(_recordSpend|_creditGrant|_creditRevoke|_releaseUSD|_reserveUSD|_spendRecord|_spendRelease|setEntitlement|revokeUserTokens|_payout|_ledger|DB\.put\(env,\s*'(acct|ent|credit|team|sub|payout|wallet)'|_withKV\(env,\s*'(acct|ent|credit|team|payout|wallet)'|op:\s*'(incr|reserve|lifeAdd)')/;
  const TRY = /try\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*catch\s*(?:\([^)]*\))?\s*\{([^{}]*)\}/g;
  const dir = R('src/worker');
  let seen = 0; const bare = [];
  for (const f of readdirSync(dir).filter(x => x.endsWith('.js'))) {
    const s = readFileSync(join(dir, f), 'utf8');
    for (const m of s.matchAll(TRY)) {
      if (!CRIT.test(m[1])) continue;
      seen++;
      if (!m[2].trim()) bare.push(f + ':' + s.slice(0, m.index).split('\n').length);
    }
  }
  /* The negative control: a scanner that matches nothing passes everything. */
  if (seen < 15) throw new Error('the scan found only ' + seen + ' guarded money or permission writes, which cannot be right - the scanner is broken, not the code.');
  if (bare.length) throw new Error(bare.length + ' money or permission write(s) are in an empty catch - report with _writeFailed(env, where, e), '
    + 'or say why it may be quiet with a /* best-effort: ... */ note:\n    ' + bare.join('\n    '));
});

/* A failure turned into an answer, counted (failure sweep, Nov 22). Nine of
   the Build 17 audit's findings were one shape - a check that failed read as
   a check that passed - and the sweep after it found four more in code no
   audit had reached. Which ones are safe cannot be told by a pattern, so
   each function's count is recorded as read, and a new one fails here until
   somebody reads it (scripts/silenced-failures.mjs). */
step('No failure is turned into an answer without being read', () => {
  const now = silencedFailures(ROOT);
  const base = JSON.parse(readFileSync(SILENCED_BASELINE, 'utf8')).sites || {};
  const total = Object.values(now).reduce((a, b) => a + b, 0);
  /* The negative control: a scanner that matches nothing passes everything. */
  if (total < 100) throw new Error('the scan found only ' + total + ' silenced failures, which cannot be right - the scanner is broken, not the code.');
  const grew = Object.entries(now).filter(([k, v]) => v > (base[k] || 0)).map(([k, v]) => k + ' (' + (base[k] || 0) + ' -> ' + v + ')');
  if (grew.length) throw new Error(grew.length + ' function(s) gained a catch that returns a value or does nothing. Read each: one that turns a failure '
    + 'into an answer that grants, sends, spends or skips a check is a defect; cleanup, logging and the strict answer are not. Then run '
    + 'node scripts/silenced-failures.mjs --write:\n    ' + grew.join('\n    '));
});

/* ── 4b. Page weight ──────────────────────────────────────────────────────
   index.html is one file and every visitor downloads all of it before the app
   exists. Nothing measured it, so it could only grow - and it had, to 2.3MB
   plain. The ceiling is set a little above where the build lands today so a
   real regression fails here rather than on somebody's phone. */
step('Page weight is under control', () => {
  /* The page AND the code file it names: a first visit downloads both, each
     compressed on its own, so the ceiling is on their sum (Nov 22). */
  const page = readFileSync(R('index.html'));
  const code = Buffer.from(pageCode(page.toString('utf8')), 'utf8');
  if (!code.length) throw new Error('index.html names no app code file (app.<hash>.js), or the file it names is missing - run node build.mjs');
  const buf = Buffer.concat([page, code]);
  const wire = gzipSync(page).length + gzipSync(code).length;
  const KB = (n) => Math.round(n / 1024) + 'KB';
  /* 620 -> 628, 2026-09-25, deliberately. The build reached 620 with the
     audit's security fixes (connector identity, readiness, discovery,
     cancellation), each of which is real code a visitor's browser runs. Dead
     code was removed first (renderPlansView, _trustBadge, _secItem,
     _vcResetScroll) and that paid for two of them. What remains that visitors
     download and never need is ~2.8KB gzipped of developer comments in the
     page shell, which the build cannot strip because index.html is its own
     source - moving those notes into docs is the next trim, not a bigger
     ceiling. */
  /* 628 -> 630, 2026-10-04, deliberately. Three features the owner asked for
     in one message - the Team plan card, "email me when AMV is done", and the
     rationed upgrade card - after ~13KB raw of dead code and CSS was removed
     first (the sidebar profile and its menu, the old Team feature cards, the
     unused Spending plan panel, four functions nothing called). What was left
     over is the new features themselves. */
  /* 630 -> 632, 2026-10-04, deliberately: the emailed sign-in / sign-up code
     step and the owner's "send me a test email" - security the owner asked for
     ("make sure no one can log into anyone else's account"). The code-free
     offline password reset was removed in the same change. */
  /* 632 -> 634, 2026-10-06, deliberately: owner-reported faults - reset codes
     that were silently not sent (now said), the captcha that had to be reloaded
     after a wrong password, Settings scroll carried between sections, and the
     test email to any inbox with its SPF/DKIM/DMARC check. Looked for a trim
     first: a scan for functions nothing calls found four, and all four are
     exercised by suites as product logic; the shell notes already live in docs.
     The new strings were shortened; what is left is the fixes themselves. */
  /* 634 -> 641, 2026-10-08, deliberately: AMV reads Word, Excel and
     PowerPoint files for real (a ZIP reader and three document readers, no
     library) and refuses what it cannot read by name - the gap list's top
     bug, where Help promised Excel and Word and the model was handed the
     archive's bytes as text. About 6.6KB gzipped. Loading it on first attach
     was weighed and declined: a second fetch is a second way for attaching a
     file to fail offline, for 1% of the page. */
  /* 641 -> 643, 2026-10-08, deliberately: one-time scheduled jobs ("run this
     Friday at 9") - the Later choice in Crew, its day picker, the chat tool's
     date, and rows that say a job ran once rather than calling it paused. The
     only unreferenced-looking candidate for a trim, amvOpenFile and its task
     panel, is the entry point desktop and editor integrations call from
     outside the page, so it stays. */
  /* 643 -> 645, 2026-10-08, deliberately: Archive and Trash for chats - the
     shelf that makes a delete survive sync (it used to be merged back from
     any device that still had the chat), the Archive menu entry, and the
     Archived & Trash screen. Three ceiling raises in one day is a trend, not
     a coincidence: the gap list is a list of features. The lever that would
     actually move this number is loading the per-country Crew catalogues on
     demand, the way language packs already are - its own measured change,
     not a side effect of this one. */
  /* 645 -> 648, 2026-10-08, deliberately: Projects that do what the screen
     said - instructions, files and project-only memory sent with every chat
     inside one - plus the fix for projects being stored under two names.
     CORRECTION, same day: this note first named the per-country Crew
     catalogues as the lever to bring the number down. Measured, they are not
     in the page at all - country facts are fetched from the server when a
     country is opened. What remains is code, and splitting code out of the
     page was measured and declined in BUNDLE-SPLIT.md; that decision, not a
     data move, is what would have to change to lower this. */
  /* 648 -> 651, 2026-10-09, deliberately: Your files - every file sent in a
     chat kept on this device (in IndexedDB, so it cannot crowd out saved
     chats) and attachable again from the paperclip or into a project. About
     2KB gzipped, all of it the feature. */
  /* 651 -> 653, 2026-10-09, deliberately: personality presets, Study mode
     (its tutoring instructions are most of it) and fill-in templates. The
     spreadsheet change before it moved the old editor out of the page and
     came out almost even (+0.15KB); this one is about 2KB of new feature. */
  /* 653 -> 656, 2026-10-10, deliberately: skills that can be edited, keep
     their version history, apply always or only when relevant, and travel
     as files (import shows the full text before adding). Measured for a
     trim first: the largest module a visitor downloads but rarely uses is
     the owner's console in 08-admin-fraud.js (~24KB gzipped, some of it
     owner-only). Moving that to an on-demand file, the way office.js and
     sheet.js are, is the lever - its own change, tracked as a task. */
  /* 656 -> 646, 2026-10-10: DOWN, the lever named above. The owner console
     (Command Center, fraud review, user list) moved to admin.js, fetched
     when the owner opens it - 9.6KB gzipped no visitor downloads any more.
     The ceiling follows it down so the room cannot be quietly spent. */
  /* 646 -> 648, 2026-10-10, deliberately: the device list (where you are
     signed in, end any one) and answers' tables that sort, copy and open as a
     spreadsheet, plus a cards block. Still 8KB under where it stood before
     the owner console moved out. */
  /* 648 -> 650, 2026-10-10, deliberately: the never-run list - commands the
     person tells AMV never to run on their computer, refused in chat, Build
     and background jobs before anything reaches the machine, and told to the
     model up front. About 1KB gzipped, all of it the feature; a safety
     control on the most consequential thing AMV does. */
  /* 650 -> 652, 2026-10-10, deliberately: memory import and export - paste
     another assistant's list or an AMV file, review each before it is added,
     secrets and duplicates left out. About 1.5KB gzipped, all of it the
     feature. A trim pass is due before the larger items on the list. */
  /* 652 -> 655, 2026-10-10, deliberately: calculators in answers - inputs
     and formula results that follow them, computed by AMV's own small
     arithmetic parser (no model code runs) - and the prompt line that offers
     them. About 3KB gzipped. THE LEVER, MEASURED: the Crew job catalogue
     (_cwDefaultJobs and the made-for lists in 10-mission-control.js) is ~58KB
     gzipped of data only the Crew screen and its sync read. It is read
     synchronously by _cwJobs, which other modules call, so moving it to an
     on-demand file is a refactor of how Crew loads - tracked as its own task,
     next after the items in flight. */
  /* 655 -> 656, 2026-10-10, deliberately: partner engines in the picker -
     other companies' models sold under AMV names, added when the server
     confirms the partner lists them (~0.5KB). This is the last raise before
     the Crew catalogue move named above, which is now the NEXT task and takes
     ~58KB gzipped out of the page; the ceiling follows it down. */
  /* 656 -> 600, 2026-10-10: DOWN, the lever named above. The Crew job
     catalogue and its country lists moved to crew-data.js, fetched once the
     page is idle (and on opening Crew if that has not happened) - the page
     went from 655KB to 599KB gzipped, 57KB no visitor waits on for the first
     paint. The ceiling follows it down so the room cannot be quietly spent.
     (A first draft of this said 596, from a mis-measurement; 600 is the real
     figure with a kilobyte of room.) */
  /* 600 -> 602, 2026-10-10, deliberately: a team's engine choice - the
     owner or an admin picks which engines the team uses, the chat menu and
     section selects say when one is turned off, and the activity log names
     the change (~1.5KB gzipped). The server enforces it; this is the part
     that tells people before a send is refused. */
  /* 602 -> 604, 2026-10-10, deliberately: using the screen through the
     bridge - five chat tools, the per-request and per-action questions with
     the place marked on a picture, and the refusal to type a password (~2KB
     gzipped). Kept in the page because the chat's tool loop asks it about
     every call; a file fetched on demand would put a network wait in front
     of a consent dialog. */
  /* 604 -> 606, 2026-10-10, deliberately: AMV as an app on phones and
     computers - the Help card that says how to install on THIS device (the
     iPhone has no prompt of its own), the one-time iPhone hint, and opening a
     chat from the share sheet or the icon's menu (~1.3KB gzipped). */
  /* 606 -> 608, 2026-10-10, deliberately: Google Docs and Sheets edited in
     place - five actions and the handshake with Google's file picker, which
     runs in a window of its own (picker.html) so Google's code never loads in
     this page (~1KB gzipped). */
  /* 608 -> 610, 2026-10-11, deliberately: AMV's cloud computer on the connect
     card (offer it where the deployment runs one, the minutes, what needs your
     own computer) and "Sign in with your company" on the sign-in screen with
     its return (~1.5KB gzipped). Both are used before anything else could be
     fetched. The owner's half of company sign-in is NOT here: it is
     team-sso.js, fetched when an owner opens the team page. */
  /* 610 -> 611, 2026-10-16, deliberately: the operator is named by the server
     (the signed session's `own` mark, read by the page) instead of a personal
     address compiled into every visitor's copy, and text boxes' hints and
     line-broken prompt cards now reach the translator (~0.3KB gzipped). Both
     run at boot, before anything could be fetched. */
  /* 611 -> 612, 2026-10-19, deliberately: a task in steps can join - a step
     waits for several that run side by side, and the chat tool says so, the
     Crew row counts how many of them are done (~0.2KB gzipped; the page was
     20 bytes under the old ceiling). The tool's schema is sent with every
     chat request, so it cannot be fetched later. */
  /* 612 -> 596, 2026-10-25, DOWN: three screens that only some visitors open
     - Mission Control, the code workspace, and Tasks / Integrations /
     Automation - left the page for files fetched on demand (crew-view.js,
     code-view.js, integrations-view.js), found by following what the rest of
     the app calls (audit #40). The page went from 20 bytes under 612 to
     ~581KB. The ceiling follows it most of the way down so the room cannot be
     quietly spent, and keeps ~15KB of it for work that has to be in the page:
     the audit called 6KB of headroom an emergency, and it was - every change
     for a day fought it. */
  /* 596 -> 586, 2026-10-26, DOWN: what each Settings pane draws left the
     page for settings-panes.js, fetched when Settings opens and prefetched
     once the page is idle (~14KB gzipped). The page went from ~585KB to
     ~571KB, and the ceiling follows it, keeping the same ~15KB of room. */
  /* 586 -> 588, 2026-11-16, UP on purpose: the owner's command-bar redesign
     (LAYER A369), the bank link dialog, the browser rows' wiring, and the
     Research Watch dialog restored after it was removed by mistake (LESSONS
     650). Owed back: the old Crew page (_cwForYouHTML, _cwMadeForHTML, the
     country pages and their styles) is still in the bundle with no screen
     drawing it, and taking it out returns several times these 2KB. */
  /* 588 -> 592, 2026-11-21, deliberately: the Build 16 audit repairs that
     live in the page - a stream counts only when the model said it ended, a
     tool call is checked against its schema and the time limit, memory off
     learns nothing and learns into the right project, a monthly job stays
     monthly, the older runner reports failed and refused steps, Crew's See
     plans goes to Plans and back, and the feedback and Read aloud buttons say
     their state. The model-facing wording added with them was shortened
     first (about 100 bytes back); what is left is the repairs themselves. */
  /* 592 -> 594, 2026-11-23, UP on purpose: the owner's redesigns of the
     upgrade page (one column, checkout as a page - LAYER A396) and of Design
     it and Work on code (one composer each - A397), with their translations'
     keys. The rules the old screens used were taken out first (~1.6KB raw
     back); what is left is the new layout itself. */
  /* 594 -> 596, 2026-11-24, UP on purpose: the owner's design pass ("not vibe
     coded") - one line-icon set (_lineIcon, 22 icons) in place of about two
     hundred emoji on Crew, Build and Design cards, and one page header on
     every section (LAYER A399/A400). Nothing it replaced was in the page: the
     emoji live in the data files fetched on demand. */
  /* 596 -> 598, 2026-11-24, UP on purpose: the owner's Build redesign ("still
     blocky, small, hard to use - sections have to feel like billion dollars",
     LAYER A401) - one composer, one mode switch and one set of starter chips
     for Design it, Build an app and Work on code. The old tile and upload
     rules it replaces were removed first (~1.4KB raw back). */
  /* 598 -> 596, 2026-11-25, DOWN: Billing's screen moved into settings-panes.js
     (~4KB gzipped off every first visit); the ceiling follows it down so the
     room cannot be quietly spent. */
  /* 596 -> 597, 2026-11-28, UP on purpose: the owner's "every connector
     centred and aesthetic, for every job in every country" - the requirements
     list, a mailbox's form, the bank link and the job hunt profile as one
     centred page with Back between them, plus the routing that sent the
     profile and web automation to a connector search. Trimmed first: three
     functions nothing called (_cwAnyCard, _cwNextLocal, _cwNeedHow), a second
     copy of the need icons, and the old requirement-row styles. What is left,
     about 1KB, is the change itself. */
  /* 597 -> 598, 2026-11-28, UP on purpose: a day of desktop, tablet and
     phone fixes found by screenshot (cut-off category rows, mismatched header
     buttons, three different phone margins, Handoff's steps, the 3+1 figure
     row, Help's icon) and a search that narrows from the last letter (CI
     measured a letter at 267ms). Trimmed first, and measured unchanged in
     every element's computed style on 12 screens: 22 top-level rules written
     twice (1.3KB raw), the overridden Handoff step styles and two more
     duplicates. What is left is about 1KB gzipped. */
  /* 598 -> 596, 2026-11-29, DOWN: the Terms of Service and the Privacy
     Policy moved into legal.js, fetched when one is opened (~3KB gzipped off
     every first visit) - after the Privacy Policy grew with what GDPR Art. 13
     asks of it and sign-in gained Show password. The ceiling follows it down. */
  /* 596 -> 599, 2026-11-30, UP: the Build 20 audit's data-integrity fixes
     (B20-C01..C10, L20-01..03, L20-12, L20-13) - each run keeps the chat,
     design, session and turn it started in, a deleted session leaves the
     screen, Lab edits a large file by exact find-and-replace instead of a
     whole-file rewrite, and a long generation says how it ended. These run on
     every save and every answer, so they belong in the page, not in a file
     fetched later. About 2KB gzipped. */
  /* 599 -> 602, 2026-11-30, UP: one answer per chat, any number of chats
     (Build 20 audit A01/A02) - each chat's turn its own record, Stop for the
     chat on screen, a permission question waiting for its own chat - and a
     message sent mid-answer held and sent when the answer finishes, as the
     leading assistant's web chat does. Both run on every send in chat, so they
     belong in the page. About 2KB gzipped. */
  /* 602 -> 606, 2026-12-06, UP: the Build 21 audit's chat fixes, which run on
     every send - a turn's request built from its own chat (AMV21-39..42), the
     long-reading record (44), each search's own results (46), the translator
     sending only AMV's own words and stopping on a useless reply (03, 09), and
     long-chat history counted by what is sent, summarised in parts and tied
     to the exact messages it covers (101-106). About 4KB gzipped. */
  /* 606 -> 608, 2026-12-06, UP: the rest of the Build 21 chat fixes, also on
     every send or render - a practice form's draft and its sent record
     (AMV21-109/110/125), the stated retry wait (118), a paused search resumed
     with its own blocks (116/117), the engine that really answered (114) and
     readable brand colors in the design instructions (132). About 2KB. */
  /* 608 -> 612, 2026-12-06, UP: Build 21 findings 11-49 on the page - the
     password-reset notice that stays until old sessions are ended (AMV21-14),
     the country-file states with Retry (20, 21), per-panel receipt loading
     (15, 16), Stop-and-open for a running build (19), the verification
     outcomes (48) and every research source reachable (49), each with the
     sentences in 17 languages. Each is a correctness fix a visitor sees. */
  /* 612 -> 616, 2026-12-06, UP: Build 21 findings 53-98 on the page - stage
     labels for every tool, the activity line under answers, research end
     states and resume, the review-only boundary's copy, outcome-true
     notifications and Crew rows. Each is behaviour, not decoration; the
     larger screens (Handoff, Crew history, notifications) stayed in their
     own fetched files. */
  /* 616 -> 618, 2026-12-08, UP: the owner's "small things the leading
     assistants do" round - AMV's mark drawn at work beside the status line,
     the busy dot on the tab's icon, recent chats grouped by when, and the
     loader that fetches the maths renderer only when a formula appears
     (KaTeX itself, ~300KB, is NOT in the page: public/katex). Each runs on
     every chat. The plan page that grew into a full checkout went to
     settings-panes.js instead, which is why this is 2KB and not 3. */
  /* 618 -> 619, 2026-12-08, UP, the same round: a picture pasted into the
     box is attached, your place in a chat is kept with an arrow back to the
     latest message, and a picture opens full size. 98 bytes over 618 after
     trimming the viewer's decoration; the remaining candidates were a
     screen nothing opens but a suite still calls (deleting it is the
     owner's call) and splitting a 1KB feature into its own file. */
  /* 619 -> 620, 2026-12-19, UP by under 100 bytes: the Build 26 audit's
     own My handoffs screen (A089-A096) needs a route, a sign-in gate entry, a
     back-button name and a stand-in in the page; the screen itself is in
     handoff-view.js. Trimmed first: _appCount, which nothing called. */
  /* 620 -> 621, 2026-12-20, UP by about 300 bytes: what 100 customer tests
     found on the page - the status panel answering what chat answers, voice
     mode ending on Escape, an account with no server said to be on this
     device only, and Enter saving every typed dialog (31 of them, the SMS
     code among them). The rest of what they found went into fetched files. */
  /* 621 -> 622, 2026-12-20, UP by under 50 bytes: a saved Coding project now
     carries how it was being looked at - the open panel, the place in the
     conversation, the split (Build 26 A080) - and saving sessions lives in the
     page. The rest of it went into code-view.js, as did about 3KB of this
     round's other Coding work. Searched first for page functions nothing
     calls: none. */
  /* 622 -> 623, 2026-12-21, UP by 133 bytes: toast() keeps one copy of a
     notice that is already showing and holds at most three at once (Build 26
     A205). Every visitor sees toasts, so it is page code, not a fetched file;
     A208's document styles went into legal.js and A201 was trimmed to fit
     before this. */
  /* 623 -> 624, 2026-12-21: two-step sign-in now has a way out when the phone
     and the codes are both gone (A197), the expired reset link lands on Forgot
     password (A198) and an address that is not a page says so (A182) - all
     boot-time or sign-in code, which cannot wait on a fetched file. Two page
     functions nothing called (cwCountry, _ctxBriefBlock) were removed first,
     the screen-name table reused instead of copied, and Stop for a Crew run
     put in the Crew file. */
  /* 624 -> 620, 2026-12-21: the retired marketplace's screens and the data
     export left the page; how AMV answers when it has made something, and a
     large project's files being read back, came in (616 now). Lowered so that
     most of what was gained stays gained. */
  const CEILING = 620 * 1024;   // gzipped, which is what actually crosses the network
  if (wire > CEILING)
    throw new Error(`index.html and its code file are ${KB(wire)} gzipped (${KB(buf.length)} raw) - over the ${KB(CEILING)} ceiling. `
      + 'Trim it, or raise the ceiling deliberately and say why.');
});

/* AMV-SP-12: the dependency audit, run from the committed lockfile rather than
   by hand in an environment somebody has to arrange. It skips itself when the
   registry is unreachable, because a gate that goes red on a train is a gate
   people learn to ignore - and it fails on any advisory nobody has written a
   reason for. */
step('Dependencies have no unassessed advisories', () => {
  /* A scan that did not run is a stage that did not run (Build 16 audit
     OPS-01/OPS-05): said as a skip, never a green tick. */
  const out = sh('node audit-deps.mjs');
  const skip = /^SKIP\s+(.*)$/m.exec(out);
  return skip ? 'skipped: ' + skip[1].slice(0, 120) : undefined;
});

/* ── 4c. The Worker, in the runtime it actually deploys to ────────────────
   Every Worker suite hands amv-backend.js an env built by hand: a Map for KV,
   an object for the Durable Object. A double encodes what its author expected
   to matter, and the first run of the real runtime found two defects in ninety
   seconds that 280 suites had never been positioned to see - one of them being
   what this Worker does with no secrets set, which is the state of every first
   deploy.

   Skipped honestly when wrangler cannot start. It binds 8877, not the 9100
   range the e2e harness uses, so it cannot collide with stage 5. */
if (!FAST) step('The Worker runs in workerd, not just in a mock', () => {
  const out = sh('node smoke-real.mjs');
  /* smoke-real.mjs exits 0 when it could not start the runtime, on purpose.
     Exit code alone cannot tell that apart from twenty-seven passing checks,
     so the note is read out of what it printed. */
  const m = /^SKIP\s+(.*)$/m.exec(out);
  return m ? 'SKIPPED: ' + m[1].trim() : '';
});

/* ── 12b. THE LOOP THAT EARNS THE MONEY, IN ORDER, ON THE REAL RUNTIME ──────

   Every step of it had unit coverage against a hand-built `env`, and none of
   it had ever been run in SEQUENCE, in one runtime, against one account - which
   is the only arrangement that catches a step that works alone and does not
   compose. The first run found one: /v1/stripe/checkout answered a real plan
   with no configured price as `unknown plan`, blaming the customer for a
   choice they made on AMV's own pricing page, while /v1/subscribe answered the
   same condition correctly. Two live routes, two different answers, and the
   comment over the wrong one described the right behaviour.

   Same skip rule as the stage above, for the same reason. */
/* ── 14b. THE THING THAT RUNS WHEN NOBODY IS THERE ─────────────────────────

   Crew's promise, in its own words: "the work happens with this window closed
   and your laptop shut". Everything behind that is a cron, and a defect in it
   is invisible by construction - nobody is watching, so it surfaces weeks
   later as "my automations never seem to do anything", from a paying customer.

   Unit suites own "a due job runs correctly": ten of them call
   runDueAutomations with a chosen time, which is the only way to make a job
   due. This owns what a hand-built env cannot reach - the real scheduled()
   handler being wired at all, the plan gate in front of it, a job surviving
   creation and read-back through the real routes, and the kill switch reaching
   the one thing that runs with no request behind it. */
if (!FAST) step('Scheduled work is wired, gated and stoppable', () => {
  const out = sh('node smoke-crew.mjs');
  const m = /^SKIP\s+(.*)$/m.exec(out);
  return m ? 'SKIPPED: ' + m[1].trim() : '';
});

/* ── 14c. AMV'S OWN BROWSER, WITH A BROWSER ────────────────────────────────

   Six suites drove it with a stand-in, all green, and it could not have started
   once (LESSONS 794). This is the deployed server, the deployed library and a
   real Chrome, on a small shop of its own. Same skip rule as the others: no
   Chrome to be had here is said, not failed. */
if (!FAST) step('AMV\'s own browser works with a real one', () => {
  const out = sh('node smoke-browser.mjs');
  const m = /^SKIP\s+(.*)$/m.exec(out);
  return m ? 'SKIPPED: ' + m[1].trim() : '';
});

if (!FAST) step('The revenue loop works end to end on the real runtime', () => {
  const out = sh('node smoke-revenue.mjs');
  const m = /^SKIP\s+(.*)$/m.exec(out);
  return m ? 'SKIPPED: ' + m[1].trim() : '';
});

/* ── 5. Deploy preflight ─────────────────────────────────────────────────── */
step('Deploy preflight', () => {
  // Preflight exits 1 when the config isn't deployable. In dev the KV id is a
  // placeholder, which SHOULD flag - so we surface that as a WARNING here rather
  // than failing the whole health gate on a known dev-time state.
  try {
    sh('node preflight.mjs');
  } catch (e) {
    const msg = e.message || '';
    const onlyPlaceholder = /PLACEHOLDER/.test(msg) &&
      (msg.match(/✗/g) || []).length <= 1;
    if (onlyPlaceholder) {
      // don't fail the gate for the expected dev placeholder; note it.
      globalThis.__preflightPlaceholderWarn = true;
      return;
    }
    throw new Error(msg);
  }
});

/* ── Verdict ─────────────────────────────────────────────────────────────── */
const secs = ((Date.now() - t0) / 1000).toFixed(1);

/* WHAT THIS COMMIT IS ALLOWED TO DEPLOY.

   A Stop hook fast-forwards main to whatever is committed, and Render deploys
   main - so an intermediate commit that happens to be red goes live, and mails
   a failure. That is most of where a mailbox full of CI failures came from: not
   one broken thing, but a red commit reaching main for the few minutes before
   the follow-up fixed it.

   So a FULL pass records which TREE it passed on. The hook pushes the branch
   always - work is never stranded - and moves main only when this marker names
   the exact tree it is about to push. Files nobody has proven stay on the
   branch, which is where unproven work belongs.

   A tree rather than a commit because a tree is what was tested, and because
   naming the commit made main unmovable under the ordinary order of working:
   edit, gate, commit. The commit that exists while the gate runs is the one
   BEFORE the changes being tested, so the marker could never match HEAD
   afterwards - and main stood still for a day and a half with six proven
   commits behind it while nothing said a word.

   --fast never writes it: it skips the suites, so it has proven nothing about
   whether the product works. */
if (!FAST) {
  try {
    /* THE TREE THIS RUN WAS ABOUT, NOT WHATEVER IS ON DISK NOW.

       This read HEAD here, at the end, twenty minutes after the run began.
       Change anything while a gate is going - which is the normal way to work
       during a twenty-minute wait - and a marker read at the end names code
       this run never saw, and the hook that moves `main` believes it.

       It happened: a run started on one tree, two commits landed while it
       worked, and it stamped the second of them green. The tests were green;
       they were green about a different tree. That is the exact shape of
       defect this repository keeps finding, and the gate's own marker was an
       instance of it.

       So the TREE is captured BEFORE the first stage and written afterwards. If
       a file moved meanwhile the marker names the tree that was actually
       proven, the hook declines to move main, and somebody runs it again -
       which is the correct outcome and the one that was not available. */
    /* NO RELEASE MARKER OVER A STAGE THAT DID NOT RUN (Build 16 audit OPS-05).
       The marker is what lets main move; a verdict that covers less than the
       whole gate is reported, never stamped. */
    if (TREE_AT_START && skipped.length) console.log(`${Y}! .gate-pass was not written: ${skipped.length} stage(s) did not run.${X}`);
    else if (TREE_AT_START) writeFileSync(join(ROOT, '.gate-pass'), TREE_AT_START + '\n');
  } catch (e) { /* not a git checkout, or git is unavailable - not a gate failure */ }
}
console.log('');
/* AMV-094: SHIPPABLE and DEPLOYABLE are two different claims, and printing one
   green line for both let a config blocker hide behind a passing test suite.
   The code can be perfect while the deploy would still fail on a placeholder
   namespace id - and "all checks passed" is exactly the sentence that stops
   anyone looking. So the verdict now says which of the two it means. */
/* And a stage that did not run is named before either verdict. "All checks
   passed" is the sentence that stops anyone looking - the same reason the
   config blocker was split out above - so it must not be printed over a stage
   that was skipped. */
if (skipped.length) {
  console.log(`${B}${Y}! ${skipped.length} stage(s) did NOT run${X}, so this verdict covers less than usual:`);
  for (const sk of skipped) console.log(`  ${Y}•${X} ${sk}`);
  console.log('');
}

if (globalThis.__preflightPlaceholderWarn) {
  console.log(`${B}${G}✓ SHIPPABLE${X} - code is ready: ${skipped.length ? 'every check that RAN passed' : 'all checks passed'} in ${secs}s.`);
  console.log(`${DIM}  (source valid · worker loads · build fresh · tests green)${X}`);
  console.log('');
  console.log(`${B}${Y}! NOT DEPLOYABLE YET${X} - 1 configuration blocker:`);
  console.log(`  ${Y}•${X} AMV_KV namespace id is still the placeholder in wrangler.toml`);
  console.log(`    ${DIM}→ npx wrangler kv namespace create AMV_KV, then paste the id${X}`);
  console.log(`${DIM}  Deploying now would fail, or write to the wrong store.${X}\n`);
  process.exit(0);
}
console.log(`${B}${G}✓ SHIPPABLE${X} - ${skipped.length ? 'every check that RAN passed' : 'all checks passed'} in ${secs}s.`);
console.log(`${DIM}  (source valid · worker loads · build fresh · tests green · config checked)${X}\n`);
process.exit(0);

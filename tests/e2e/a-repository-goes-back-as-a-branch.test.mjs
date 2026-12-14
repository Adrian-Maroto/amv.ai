/* A REPOSITORY OPENED IN THE CLOUD WORKSPACE GOES BACK AS A BRANCH.

   The page half of cloud coding (36c-cloud-repo.js, its actions in
   cloud-repo.js). What changed is asked of git in the workspace, relative to
   the commit that was copied - committed or not; a commit can be saved there
   (research F037) and is read back from git before it is called saved; every
   file is listed before anything leaves; and the push builds on the commit
   that was copied, can remove files, carries the commits' messages, and
   offers the pull request as a separate press. The workspace and GitHub are
   stood in for at the page's own seams (bridgeExec, bridgeRead,
   _connActRun) - and the commit command itself is then run by a real shell in
   a real git repository. */
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
const BASE = 'a'.repeat(40);
await page.evaluate(() => _lazyLoad('cloud-repo.js', () => window._cloudRepoReady === 1));
/* A stand-in workspace: git answers by what it is asked (built in the page
   from plain data - the page's policy rightly refuses eval). */
const GIT = (answers) => answers;
await page.evaluate(() => { window.__git = (a) => async (cmd, o) => { window.__calls.push(['exec', cmd, o.cwd]); for (const [k, v] of Object.entries(a)) if (cmd.includes(k)) return v; return { exitCode: 0, stdout: '' }; }; });

section('What changed is read from git, renames and removals included');
{
  const r = await page.evaluate(() => window._cloudRepoChanges(' M src/a.js\0?? new.txt\0 D old.txt\0R  b.js\0a.js\0 M .amv-checkout.json\0'));
  ok(r.changed.join() === 'src/a.js,new.txt,b.js', 'changed and new files, and the new name of a renamed one', r.changed);
  ok(r.deleted.join() === 'old.txt,a.js', 'removed files, and the old name of a renamed one', r.deleted);
}

section('The card says what was opened and what was not copied');
{
  const h = await page.evaluate((b) => {
    CLOUD_REPO_STATE.open = { repo: 'octo/hello', ref: 'main', base: b, folder: 'repos/hello', files: 2, tracked: true,
      skipped: [{ path: 'logo.png', why: 'not text' }, { path: '<img src=x onerror=1>', why: 'not text' }], skippedCount: 2 };
    const d = document.createElement('div'); d.innerHTML = _cloudRepoHTML(); document.body.appendChild(d);
    const t = d.textContent; const img = !!d.querySelector('img'); d.remove(); return { t, img };
  }, BASE);
  ok(/octo\/hello/.test(h.t) && /repos\/hello/.test(h.t) && /2 files at aaaaaaa/.test(h.t) && /2 not copied/.test(h.t), 'which repository, where, how many, at which commit, and how many were left out', h.t.slice(0, 200));
  ok(/logo\.png/.test(h.t) && !h.img, 'each file left out is named, as text', h.img);
}

section('Sending lists every file first, then pushes from the copied commit');
{
  const r = await page.evaluate(async ([b, git]) => {
    const real = { exec: window.bridgeExec, read: window.bridgeRead, act: window._connActRun };
    window.__calls = []; const calls = window.__calls;
    window.bridgeExec = window.__git(git);
    window.bridgeRead = async (p) => { calls.push(['read', p]); return { content: 'export const answer = 43;\n' }; };
    window._connActRun = async (name, args) => { calls.push(['act', name, args]); return { repo: args.repo, branch: args.branch, verified: true }; };
    try {
      const p = _cloudRepoSend();
      await new Promise(x => setTimeout(x, 300));
      const shown = (document.querySelector('#ovr') || {}).textContent || '';
      const before = calls.filter(c => c[0] === 'act').length;
      document.getElementById('ghp-go').click();
      await p; await new Promise(x => setTimeout(x, 200));
      const toasts = [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent);
      return { calls, shown, before, toasts };
    } finally { Object.assign(window, { bridgeExec: real.exec, bridgeRead: real.read, _connActRun: real.act }); }
  }, [BASE, GIT({ 'git diff --name-status': { exitCode: 0, stdout: 'M\0src/app.js\0D\0README.md\0M\0.amv-checkout.json\0' }, 'git ls-files --others': { exitCode: 0, stdout: 'new.txt\0' },
    'git log --format=%s%x00': { exitCode: 0, stdout: 'Second step\0First step\0' }, 'git status': { exitCode: 0, stdout: ' M src/app.js\0' } })]);
  const ex = r.calls.filter(c => c[0] === 'exec'), push = r.calls.find(c => c[0] === 'act');
  ok(ex.some(c => c[1] === 'git diff --name-status -z --no-renames ' + BASE && c[2] === 'repos/hello') && ex.some(c => c[1] === 'git log --format=%s%x00 ' + BASE + '..HEAD'), 'git is asked what changed since the copied commit - committed or not - in the repository’s folder', ex.map(c => c[1]));
  ok(/src\/app\.js/.test(r.shown) && /new\.txt/.test(r.shown) && /README\.md/.test(r.shown) && /removed/.test(r.shown) && /aaaaaaa/.test(r.shown) && /First step · Second step/.test(r.shown), 'every file, the removal, the starting commit and the commit messages are shown first', r.shown.slice(0, 400));
  ok(r.before === 0, 'nothing was sent before Send was pressed', r.before);
  ok(push && push[1] === 'github.push' && push[2].baseSha === BASE && push[2].deletes.join() === 'README.md' && push[2].message === 'First step\nSecond step'
     && push[2].files.map(f => f.path).join() === 'src/app.js,new.txt' && push[2].repo === 'octo/hello', 'the push builds on the copied commit, with the changes, the new file, the removal and the commits’ messages', push && push[2]);
  ok(r.toasts.some(t => /Open pull request/.test(t)), 'and the pull request is offered as its own press', r.toasts);
}

section('Save a commit: written by the person, read back from git');
let sentCommand = '';
{
  const r = await page.evaluate(async ([git, gitBad]) => {
    const real = { exec: window.bridgeExec }; window.__calls = [];
    document.querySelectorAll('#toast-wrap .toast').forEach(t => t.remove());
    window.bridgeExec = window.__git(git);
    try {
      const p = _cloudRepoCommit(document);
      await new Promise(x => setTimeout(x, 200));
      document.getElementById('crc-go').click();
      await new Promise(x => setTimeout(x, 100));
      const empty = { err: document.getElementById('crc-err').textContent, ran: window.__calls.length };
      document.getElementById('crc-msg').value = "Fix the total's tax $(touch /tmp/amv-pwned) `id` \"quoted\"";
      document.getElementById('crc-go').click();
      const out = await p;
      const toasts = [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent);
      const cmd = (window.__calls.find(c => / commit -q -m /.test(c[1])) || [])[1] || '';
      window.__calls = []; document.querySelectorAll('#toast-wrap .toast').forEach(t => t.remove());
      window.bridgeExec = window.__git(gitBad);
      const bad = await _cloudRepoCommitAs(CLOUD_REPO_STATE.open, 'Something else', document);
      const badToasts = [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent);
      return { empty, out, toasts, cmd, bad, badToasts };
    } finally { window.bridgeExec = real.exec; }
  }, [GIT({ 'git log -1 --format=%H%x00%s': { exitCode: 0, stdout: 'b'.repeat(40) + "\0Fix the total's tax $(touch /tmp/amv-pwned) `id` \"quoted\"\n" } }),
      GIT({ 'git log -1 --format=%H%x00%s': { exitCode: 0, stdout: 'c'.repeat(40) + '\0An older commit\n' } })]);
  ok(/Write what you changed/.test(r.empty.err) && r.empty.ran === 0, 'an empty message is refused, and nothing is run', r.empty);
  ok(/^git add -A -- \. ':\(exclude\)\.amv-checkout\.json' && git -c user\.name='[^']*' -c user\.email=workspace@amv\.invalid commit -q -m '/.test(r.cmd), 'every change is added, the checkout record left out, and committed with the message', r.cmd);
  ok(r.out && r.out.sha === 'b'.repeat(40) && r.toasts.some(t => /Saved commit bbbbbbb: Fix the total's tax/.test(t)), 'it is called saved only once git’s newest commit is that one', r);
  ok(r.bad === null && r.badToasts.some(t => /Git did not confirm the commit/.test(t)), 'when git’s newest commit is a different one, it is not called saved', r.badToasts);
  sentCommand = r.cmd;
}

section('The commit, run by a real shell in a real repository, runs nothing hidden in the message');
{
  const dir = mkdtempSync(join(tmpdir(), 'amv-commit-'));
  try {
    const sh = (c) => execFileSync('/bin/sh', ['-c', c], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', HOME: dir } });
    sh('git init -q && git -c user.name=t -c user.email=t@t commit -q --allow-empty -m base');
    writeFileSync(join(dir, 'app.js'), 'const tax = 0.2;\n'); writeFileSync(join(dir, '.amv-checkout.json'), '{}');
    try { rmSync('/tmp/amv-pwned', { force: true }); } catch (e) {}
    sh(sentCommand);
    const subject = sh('git log -1 --format=%s').trim(), files = sh('git show --name-only --format= HEAD').trim();
    let pwned = true; try { execFileSync('test', ['-e', '/tmp/amv-pwned']); } catch (e) { pwned = false; }
    ok(subject === "Fix the total's tax $(touch /tmp/amv-pwned) `id` \"quoted\"" && !pwned, 'the message is committed exactly as written, and the command inside it never ran', { subject, pwned });
    ok(files === 'app.js', 'the change is in the commit, and the checkout record is not', files);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

section('A workspace that slept says so, and sends nothing');
{
  const r = await page.evaluate(async () => {
    const real = { exec: window.bridgeExec, act: window._connActRun }; let acted = 0;
    window.bridgeExec = async () => ({ exitCode: 128, stdout: '', stderr: 'not a git repository' });
    window._connActRun = async () => { acted++; return {}; };
    document.querySelectorAll('#toast-wrap .toast').forEach(t => t.remove());
    try { await _cloudRepoSend(); } finally { Object.assign(window, { bridgeExec: real.exec, _connActRun: real.act }); }
    return { acted, toasts: [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent) };
  });
  ok(r.acted === 0 && r.toasts.some(t => /may have slept/.test(t)), 'the folder being gone is said in those words', r);
}

ok(errors.length === 0, 'no JavaScript errors', errors.slice(0, 3));
await app.close();
if (report('a-repository-goes-back-as-a-branch') > 0) process.exitCode = 1;
done();

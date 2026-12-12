/* CODING STARTS FROM A REPOSITORY (Dec 12; the leading coding agent's new
   session names a repository and a branch). With GitHub's answers stood in
   for, through the real picker and the real dialogs:
     · Repository is beside the box on a new session, and only there;
     · it lists the repositories, then the branches (default first), and the
       files at that branch open as the project, with the repository, branch
       and commit named, and what was not opened said;
     · sending back sends only what changed since then, deletions included,
       as a new branch built on that exact commit - the dialog lists each;
     · nothing changed means nothing is sent;
     · the repository it came from is kept with the session. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.waitForTimeout(400);
const BASE = 'd'.repeat(40);
await page.evaluate(async (BASE) => {
  document.querySelectorAll('.cc-banner,#cookie-consent-banner').forEach(b => b.remove());
  setTab('script'); for (let i = 0; i < 80 && !window.__devRepoOn; i++) await new Promise(x => setTimeout(x, 100));
  window._wsNew('script'); await new Promise(x => setTimeout(x, 300));
  window.__calls = [];
  window._ghConnection = async () => ({ ok: true });
  window._connActRun = async (name, args) => {
    window.__calls.push({ name, args });
    if (name === 'github.repos') return [{ full: 'octo/hello', branch: 'main', private: false }, { full: 'octo/other', branch: 'main' }];
    if (name === 'github.push') return { repo: args.repo, branch: args.branch, files: args.files.length, commit: 'e'.repeat(7), url: 'https://github.com/' + args.repo + '/tree/' + args.branch };
    throw new Error('unexpected ' + name);
  };
  AMV_API._fetch = async (path, init) => {
    const body = JSON.parse(init.body || '{}'); window.__calls.push({ name: path, args: body });
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path === '/v1/github/branches') return J({ ok: true, repo: body.repo, default: 'main', branches: ['main', 'dev'] });
    if (path === '/v1/github/snapshot') return J({ ok: true, repo: body.repo, ref: body.ref, base: BASE,
      files: [{ path: 'index.html', text: '<!doctype html><h1>Hello</h1>\n' }, { path: 'src/app.js', text: 'export const a = 1;\n' }, { path: 'README.md', text: '# Hello\n' }],
      skipped: [{ path: 'logo.png', why: 'not text' }], skippedCount: 1 });
    return new Response('{}', { status: 404 });
  };
}, BASE);

section('Repository is beside the box on a new session');
{
  const r = await page.evaluate(() => { const b = document.getElementById('dev-repo'); return { there: !!b, shown: !!b && b.getBoundingClientRect().width > 0, inBox: !!b && !!b.closest('.dev-input'), label: b && b.getAttribute('aria-label') }; });
  ok(r.there && r.shown && r.inBox, 'a Repository button sits in the box', r);
  ok(r.label === 'Start from a GitHub repository', 'and says what it does', r.label);
}

section('A repository and a branch open as the project');
{
  await page.click('#dev-repo');
  await page.waitForSelector('#ovr [data-ghr]', { timeout: 5000 });
  ok(await page.locator('#ovr [data-ghr]').count() === 2, 'the repositories are listed');
  await page.click('#ovr [data-ghr="0"]');
  await page.waitForSelector('#dev-repo-branch', { timeout: 5000 });
  const opts = await page.evaluate(() => [...document.querySelectorAll('#dev-repo-branch option')].map(o => o.value + '|' + o.selected));
  ok(JSON.stringify(opts) === JSON.stringify(['main|true', 'dev|false']), 'then its branches, the default first and chosen', opts);
  await page.selectOption('#dev-repo-branch', 'dev');
  await page.click('#ghp-go');
  await page.waitForFunction(() => _DEV.gh && _DEV.gh.repo === 'octo/hello', null, { timeout: 5000 });
  const r = await page.evaluate(() => ({ files: Object.keys(_DEV.project).sort(), gh: { repo: _DEV.gh.repo, ref: _DEV.gh.ref, base: _DEV.gh.base },
    sys: _DEV.log.filter(m => m.role === 'sys').map(m => m.text), snap: window.__calls.find(c => c.name === '/v1/github/snapshot'),
    tag: (document.getElementById('dev-repo-tag') || {}).textContent || '', repoBtn: (() => { const b = document.getElementById('dev-repo'); return !!b && b.getBoundingClientRect().width > 0; })() }));
  ok(r.snap && r.snap.args.repo === 'octo/hello' && r.snap.args.ref === 'dev', 'the chosen branch is the one read', r.snap);
  ok(JSON.stringify(r.files) === JSON.stringify(['README.md', 'index.html', 'src/app.js']), 'its files are the project', r.files);
  ok(r.gh.ref === 'dev' && r.gh.base === 'd'.repeat(40), 'the session remembers the repository, branch and commit', r.gh);
  ok(/Opened octo\/hello on dev at ddddddd: 3 files/.test(r.sys.join(' ')) && /logo\.png - not text/.test(r.sys.join(' ')), 'and says what opened and what did not', r.sys);
  ok(r.tag === 'octo/hello · dev' && !r.repoBtn, 'the repository is named beside Library, and the start button is gone', r);
}

section('Sending back sends only what changed, on that commit');
{
  await page.evaluate(() => { _devSetFile('src/app.js', 'export const a = 2;\n'); _devSetFile('src/new.js', 'export const b = 1;\n'); delete _DEV.project['README.md']; });
  await page.evaluate(() => _devPushToGitHub());
  await page.waitForSelector('#ghp-go', { timeout: 5000 });
  const list = await page.evaluate(() => ({ title: document.getElementById('ghp-t').textContent, rows: [...document.querySelectorAll('.ghp-f')].map(li => li.textContent), picker: !!document.querySelector('#ovr [data-ghr]') }));
  ok(list.title === 'Send 3 changes to octo/hello?' && !list.picker, 'it goes back to the repository it came from, without asking which', list);
  ok(list.rows.length === 3 && list.rows.some(t => /src\/app\.js.*changed/.test(t)) && list.rows.some(t => /src\/new\.js.*new/.test(t)) && list.rows.some(t => /README\.md.*removed/.test(t)), 'each change is listed: changed, new and removed - and unchanged files are not', list.rows);
  await page.click('#ghp-go');
  await page.waitForFunction(() => window.__calls.some(c => c.name === 'github.push'), null, { timeout: 5000 });
  const push = await page.evaluate(() => window.__calls.find(c => c.name === 'github.push').args);
  ok(push.repo === 'octo/hello' && push.base === 'dev' && push.baseSha === 'd'.repeat(40), 'built on the commit the session started from', { repo: push.repo, base: push.base, baseSha: push.baseSha });
  ok(JSON.stringify(push.files.map(f => f.path).sort()) === JSON.stringify(['src/app.js', 'src/new.js']) && JSON.stringify(push.deletes) === JSON.stringify(['README.md']), 'only the changed files go, and the removal with them', { files: push.files.map(f => f.path), deletes: push.deletes });
  ok(push.branch !== 'dev' && push.branch !== 'main', 'onto a new branch, never the one it came from', push.branch);
  await page.waitForTimeout(200);
  const said = await page.evaluate(() => { const m = _DEV.log[_DEV.log.length - 1]; return { text: m.text, gh: m.gh }; });
  ok(/Sent 3 changes to \*\*octo\/hello\*\*/.test(said.text) && said.gh && said.gh.base === 'dev', 'the transcript says so, with a way to open a pull request', said);
}

section('Nothing changed means nothing is sent; the link is kept with the session');
{
  const n = await page.evaluate(async () => {
    const g = _DEV.gh; for (const p of Object.keys(_DEV.project)) g.sums[p] = window._devRepoSum(_DEV.project[p].content);
    for (const p of Object.keys(g.sums)) if (!_DEV.project[p]) delete g.sums[p];
    const before = window.__calls.length; await _devPushToGitHub(); await new Promise(x => setTimeout(x, 200));
    return { calls: window.__calls.length - before, modal: !!document.getElementById('ghp-go'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '), snap: _sessSnapshot('dev').gh };
  });
  ok(n.calls === 0 && !n.modal && /Nothing has changed since octo\/hello was opened/.test(n.toasts), 'with nothing changed, nothing is sent and it says why', n);
  ok(n.snap && n.snap.repo === 'octo/hello' && n.snap.base === 'd'.repeat(40), 'and the saved session keeps where it came from', n.snap);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('coding-starts-from-a-repository') > 0) process.exitCode = 1;
done();

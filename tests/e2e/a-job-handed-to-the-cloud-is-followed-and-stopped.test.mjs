/* A JOB HANDED TO THE CLOUD IS FOLLOWED, AND CAN BE STOPPED (Dec 12).

   The cloud workspace card's "Hand off a job" (src/runs/cloud-runs.js, the
   server half is tests/worker/a-run-keeps-going-without-the-tab). In a real
   browser, with AMV's server stood in for at AMV_API._fetch:
   - the box is fetched on the press, and says before starting that the run
     goes on without asking and that the workspace is cleared after it;
   - Start sends what was typed and the folder, and nothing else;
   - steps are asked for by number - each request names the last step drawn,
     so nothing is drawn twice and nothing is skipped;
   - what the run says is drawn as text: markup in it stays words;
   - Stop is sent for this run, and the box shows it stopping, then stopped;
   - a reload finds the run again while it is going, and forgets it once it
     has ended; a run the server no longer has is said as that. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const app = await bootApp({ tab: 'chat', user: { name: 'Pat', email: 'pat@example.com', ini: 'P' } });
const { page, errors } = app;
const ID = 'run_0123456789abcdef01234567';

const serve = (answers) => page.evaluate((answers) => {
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  window.__calls = [];
  window.__answers = answers;
  AMV_API._fetch = async (path, opts) => {
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    window.__calls.push({ path, body });
    let a = window.__answers[path] || { status: 404, body: { error: 'not_found' } };
    if (path === '/v1/runs/events' && window.__events) {
      const after = +(body && body.after) || 0;
      a = { status: 200, body: { ok: true, status: window.__status, usage: window.__usage || null, cites: window.__cites || null, events: window.__events.filter(e => e.seq > after) } };
    }
    return { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.body };
  };
}, answers);
const calls = () => page.evaluate(() => window.__calls);
const setRun = (status, events) => page.evaluate(([s, e]) => { window.__status = s; window.__events = e; }, [status, events]);
const wait = (ms) => page.waitForTimeout(ms);

const mountCard = () => page.evaluate(async () => {
  _connMachineOpen = true;
  if (S.tab !== 'integrations') setTab('integrations'); else renderIntegrationsView();
  await new Promise(r => setTimeout(r, 300));
  const host = document.querySelector('.conn-machine-b');
  host.closest('details').open = true;
  return !!host.querySelector('#brg-run');
});

const INFO = { status: 200, body: { ok: true, available: true, allowed: true, minPlan: 'pro', minutes: { used: 3, cap: 600 } } };
await serve({ '/v1/computer/info': INFO, '/v1/computer/status': { status: 200, body: { exec: { running: 0, max: 4 }, mcp: [] } },
              '/v1/runs': { status: 200, body: { ok: true, id: ID, folder: 'site' } }, '/v1/runs/stop': { status: 200, body: { ok: true, status: 'stopping' } } });
await page.evaluate(() => bridgeCloudConnect());

section('The box is asked for, and says what it will do before anything starts');
{
  ok(await mountCard(), 'the connected cloud workspace card offers "Hand off a job"');
  ok(!(await page.evaluate(() => typeof window._amvRunsOpen === 'function')), 'and its screen is not in the page until asked for');
  await page.click('#brg-run');
  await page.waitForSelector('#run-prompt');
  const t = await page.evaluate(() => document.getElementById('brg-run-box').innerText);
  ok(/without asking/.test(t) && /cleared 5 minutes/.test(t) && /40 rounds/.test(t), 'it says it runs each step without asking, for how long, and that the workspace is cleared after', t);
  ok(/deleted 30 days after it ends/.test(t), 'and how long the run itself is kept', t);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'run-prompt'), 'and the cursor is in the box');
  if (SHOTS) for (const [n, theme, vw] of [['light', 'light', 1280], ['dark', 'dark', 1280], ['phone', 'dark', 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((th) => { document.body.classList.toggle('light', th === 'light'); document.getElementById('cookie-consent-banner')?.remove(); document.getElementById('brg-run-box').scrollIntoView({ block: 'start' }); }, theme);
    await page.fill('#run-prompt', 'Add a contact page, run the tests and fix what fails.');
    await page.locator('#brg-run-box').screenshot({ path: SHOTS + '/run-form-' + n + '.png' });
  }
}

section('Start sends what was typed, and the folder');
{
  await page.fill('#run-prompt', 'Add a contact page and run the tests');
  await page.fill('#run-folder', 'site');
  await setRun('running', [{ seq: 1, type: 'status', status: 'running', text: 'Started in your cloud workspace.' }]);
  await page.click('#run-go');
  await page.waitForSelector('#run-log');
  const c = (await calls()).find(x => x.path === '/v1/runs');
  ok(c && c.body.prompt === 'Add a contact page and run the tests' && c.body.folder === 'site' && Object.keys(c.body).length === 2, 'exactly the job and the folder', c);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('amv-run')).id) === ID, 'and this browser remembers the run');
}

section('Steps are asked for by number, and drawn once each, as text');
{
  await wait(600);
  await setRun('running', [
    { seq: 1, type: 'status', status: 'running', text: 'Started in your cloud workspace.' },
    { seq: 2, type: 'text', text: 'Making the page. <img src=x onerror="window.__owned=1">' },
    { seq: 3, type: 'tool', name: 'run_command', input: { command: 'npm test', cwd: '' } },
    { seq: 4, type: 'result', name: 'run_command', ok: false, text: 'exit 1\n1 failing' },
  ]);
  await wait(2600);
  const s = await page.evaluate(() => ({ n: document.querySelectorAll('#run-log > li').length, imgs: document.querySelectorAll('#run-log img').length,
    owned: !!window.__owned, text: document.getElementById('run-log').innerText, bad: document.querySelectorAll('#run-log .run-bad').length,
    head: document.getElementById('run-status').textContent, stop: !document.getElementById('run-stop').hidden }));
  /* Since Dec 12 the command and what it printed fold under one line, so
     four events are three rows: a status, the run's words, the fold. */
  ok(s.n === 3 && await page.evaluate(() => document.querySelectorAll('#run-log .run-fold-b > li').length) === 2, 'four steps, the first not drawn twice - the command and its output folded together', s.n);
  ok(s.imgs === 0 && !s.owned && /<img src=x/.test(s.text), 'markup the run wrote stays words', s);
  ok(/\$ npm test/.test(s.text) && /1 failing/.test(s.text) && s.bad === 1, 'the command, what it printed, and the failure marked', s.text);
  ok(/close this tab/.test(s.head) && s.stop, 'it says it is working and that the tab can close, with Stop offered', s.head);
  ok(await page.isVisible('#run-stop') && !(await page.isVisible('#run-new')), 'and only Stop is on screen while it runs - not "Start another"');
  await page.waitForFunction(() => window.__calls.some(x => x.path === '/v1/runs/events' && x.body.after === 4), null, { timeout: 6000 }).catch(() => {});
  const afters = (await calls()).filter(x => x.path === '/v1/runs/events').map(x => x.body.after);
  ok(afters[0] === 0 && afters.includes(1) && afters.includes(4), 'each request names the last step it drew', afters);
  ok((await calls()).filter(x => x.path === '/v1/runs/events').every(x => x.body.id === ID), 'and the run it is about');
  if (SHOTS) for (const [n, theme, vw] of [['light', 'light', 1280], ['dark', 'dark', 1280], ['phone', 'dark', 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((th) => { document.body.classList.toggle('light', th === 'light'); document.getElementById('cookie-consent-banner')?.remove(); document.getElementById('brg-run-box').scrollIntoView({ block: 'start' }); }, theme);
    await page.locator('#brg-run-box').screenshot({ path: SHOTS + '/run-steps-' + n + '.png' });
  }
}

section('At phone width nothing runs off the side');
{
  await page.setViewportSize({ width: 390, height: 844 });
  const w = await page.evaluate(() => { const b = document.getElementById('brg-run-box'); b.scrollIntoView({ block: 'start' }); const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, doc: document.documentElement.scrollWidth, vw: innerWidth }; });
  ok(w.left >= 0 && w.right <= w.vw && w.doc <= w.vw, 'the box sits inside the screen and the page does not scroll sideways', w);
  if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: SHOTS + '/run-phone-screen.png' }); }
  await page.setViewportSize({ width: 1280, height: 900 });
}

section('A reload finds it while it is going');
{
  await page.evaluate(() => { const b = document.getElementById('brg-run-box'); b.replaceChildren(); b.hidden = true; });
  await mountCard();
  await page.waitForSelector('#run-log', { timeout: 5000 });
  await wait(600);
  const n = await page.evaluate(() => document.querySelectorAll('#run-log > li').length);
  ok(n === 3, 'the card opens the run again, without a press, with its steps', n);
}

section('Stop is sent for this run, and the box follows it to stopped');
{
  await page.click('#run-stop');
  await wait(300);
  const st = (await calls()).filter(x => x.path === '/v1/runs/stop');
  ok(st.length === 1 && st[0].body.id === ID, 'one Stop, for this run', st);
  await setRun('stopped', [
    { seq: 1, type: 'status', status: 'running', text: 'Started in your cloud workspace.' },
    { seq: 2, type: 'text', text: 'Making the page.' }, { seq: 3, type: 'tool', name: 'run_command', input: { command: 'npm test' } },
    { seq: 4, type: 'result', name: 'run_command', ok: false, text: 'exit 1' },
    { seq: 5, type: 'status', status: 'stopping', text: 'Stopping - nothing new starts after the step running now.' },
    { seq: 6, type: 'status', status: 'stopped', text: 'Stopped. Nothing more ran after this.' },
  ]);
  await wait(2600);
  const s = await page.evaluate(() => ({ head: document.getElementById('run-status').textContent, stop: document.getElementById('run-stop').hidden,
    again: !document.getElementById('run-new').hidden, kept: localStorage.getItem('amv-run'), n: document.querySelectorAll('#run-log > li').length }));
  ok(s.head === 'Stopped.' && s.stop && s.again, 'it says stopped, Stop is gone and another can start', s);
  await page.evaluate(() => { window.__usage = { in: 12345, out: 2345, usd: 0.0722 }; });
  ok(!(await page.isVisible('#run-stop')) && await page.isVisible('#run-new'), 'as it looks on screen too');
  ok(s.kept === null && s.n === 5, 'the ended run is forgotten by this browser, and all six steps are there (the command and its result in one fold)', s);
  await page.evaluate(() => window._amvRunsOpen(document.getElementById('brg-run-box'), null));
  await page.evaluate((id) => { localStorage.setItem('amv-run', JSON.stringify({ id, folder: 'site' })); window._amvRunsOpen(document.getElementById('brg-run-box'), null); }, ID);
  await page.waitForFunction(() => /engine time/.test((document.getElementById('run-cost') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('run-cost').textContent) === 'Used about $0.0722 of engine time (12,345 tokens in, 2,345 out).', 'what the run cost is shown', await page.evaluate(() => document.getElementById('run-cost').textContent));
  await page.evaluate(() => { window.__usage = null; });
  const before = (await calls()).filter(x => x.path === '/v1/runs/events').length;
  await wait(2600);
  ok((await calls()).filter(x => x.path === '/v1/runs/events').length === before, 'and nothing more is asked once it has ended');
  await page.click('#run-new');
  ok(await page.evaluate(() => !!document.getElementById('run-prompt')), '"Start another" brings the form back');
}

section('A check: sent, its runs shown, and the verdict is the server\'s');
{
  await page.evaluate(() => neverRunSave('git push\nnpm publish'));
  await page.fill('#run-prompt', 'Fix the failing test');
  await page.fill('#run-check', 'npm test');
  await setRun('running', [{ seq: 1, type: 'status', status: 'running', text: 'Started in your cloud workspace.' }]);
  await page.click('#run-go');
  await page.waitForSelector('#run-log');
  const c = (await calls()).filter(x => x.path === '/v1/runs').pop();
  ok(c.body.check === 'npm test' && c.body.prompt === 'Fix the failing test', 'the check goes with the job', c.body);
  ok(JSON.stringify(c.body.never) === '["git push","npm publish"]', 'and so do the commands this person told AMV never to run', c.body.never);
  await page.evaluate(() => neverRunSave(''));
  await page.evaluate(() => { window.__verdict = 'fixed'; });
  await page.evaluate(() => { const f = AMV_API._fetch; AMV_API._fetch = async (p, o) => { const r = await f(p, o); if (p !== '/v1/runs/events') return r; const d = await r.json(); d.verdict = window.__verdict; return { ok: r.ok, status: r.status, json: async () => d }; }; });
  await setRun('done', [
    { seq: 1, type: 'status', status: 'running', text: 'Started in your cloud workspace.' },
    { seq: 2, type: 'check', phase: 'before', command: 'npm test', exit: 1, ok: false, text: 'exit 1\n2 failing' },
    { seq: 3, type: 'check', phase: 'after', command: 'npm test', exit: 0, ok: true, text: 'exit 0\nall passing' },
    { seq: 4, type: 'status', status: 'done', text: 'Done. The check failed before and passes now.' },
  ]);
  await page.waitForFunction(() => /passes now/.test(document.getElementById('run-status').textContent), null, { timeout: 6000 }).catch(() => {});
  const s = await page.evaluate(() => ({ head: document.getElementById('run-status').textContent, bad: document.getElementById('run-status').classList.contains('run-st-bad'), log: document.getElementById('run-log').innerText, red: document.querySelectorAll('#run-log .run-bad').length }));
  ok(s.head === 'Finished. The check failed before and passes now.' && !s.bad, 'the status line carries the verdict', s);
  ok(/Check before: npm test/.test(s.log) && /2 failing/.test(s.log) && /Check after: npm test/.test(s.log) && /all passing/.test(s.log) && s.red === 1, 'both runs of the check are shown with what they printed, the failing one marked', s.log);
  await page.click('#run-new');
  await page.fill('#run-prompt', 'Tidy up'); await page.fill('#run-check', 'npm test');
  await page.evaluate(() => { window.__verdict = 'broke'; });
  await setRun('done', [{ seq: 1, type: 'status', status: 'done', text: 'Done. The check passed before and fails now.' }]);
  await page.click('#run-go');
  await page.waitForFunction(() => /fails now/.test((document.getElementById('run-status') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
  const b = await page.evaluate(() => ({ head: document.getElementById('run-status').textContent, bad: document.getElementById('run-status').classList.contains('run-st-bad') }));
  ok(b.head === 'Finished. The check passed before and fails now.' && b.bad, 'a run that broke the check is marked, not called finished and fine', b);
  await page.click('#run-new');
  await page.fill('#run-prompt', 'Fix it'); await page.fill('#run-check', 'npm test');
  await page.evaluate(() => { window.__verdict = 'fixed'; const f = AMV_API._fetch; AMV_API._fetch = async (p, o) => { const r = await f(p, o); if (p !== '/v1/runs/events') return r; const d = await r.json(); d.testsChanged = ['tests/app.test.js']; return { ok: r.ok, status: r.status, json: async () => d }; }; });
  await setRun('done', [{ seq: 1, type: 'tests', files: ['tests/app.test.js'], text: 'x' }, { seq: 2, type: 'status', status: 'done', text: 'Done.' }]);
  await page.click('#run-go');
  await page.waitForFunction(() => /trusting/.test((document.getElementById('run-status') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
  const w = await page.evaluate(() => ({ head: document.getElementById('run-status').textContent, bad: document.getElementById('run-status').classList.contains('run-st-bad'), log: document.getElementById('run-log').innerText }));
  ok(w.head === 'Finished. The check failed before and passes now. Test files changed too - read them before trusting this.' && w.bad, 'a "fixed" that came with edited tests says so, and is not shown as plainly fine', w);
  ok(/Test files changed during the run: tests\/app\.test\.js\. Read them to be sure no test was weakened\./.test(w.log), 'and names the files in the steps', w.log);
  await page.click('#run-new');
}

section('A part handed to a helper is shown as a step of its own');
{
  await page.fill('#run-prompt', 'Make the docs');
  await page.evaluate(() => { window.__verdict = null; });
  await setRun('running', [{ seq: 1, type: 'delegate', child: 'run_0123456789abcdef01234568', task: 'Write the docs <i>now</i>', tools: ['write_file'], rounds: 3, folder: 'site/docs' }]);
  await page.click('#run-go');
  await page.waitForFunction(() => /Handed to a helper/.test((document.getElementById('run-log') || {}).innerText || ''), null, { timeout: 6000 }).catch(() => {});
  const s = await page.evaluate(() => ({ log: document.getElementById('run-log').innerText, i: document.querySelectorAll('#run-log i').length }));
  ok(/Handed to a helper: Write the docs <i>now<\/i>/.test(s.log) && /In site\/docs · write_file · up to 3 rounds/.test(s.log) && s.i === 0, 'the task, its folder, its tools and its budget - as text', s);
  await page.evaluate(() => { window.__events = null; window.__answers['/v1/runs/stop'] = { status: 200, body: { ok: true, status: 'stopping' } }; });
  await page.click('#run-stop').catch(() => {});
  await page.evaluate(() => { localStorage.removeItem('amv-run'); });
  await page.evaluate(() => window._amvRunsOpen(document.getElementById('brg-run-box'), null));
}

section('A report that cites ranges not in the files is marked');
{
  await page.evaluate((id) => { window.__answers['/v1/runs/events'] = undefined; delete window.__answers['/v1/runs/events']; window.__events = [{ seq: 1, type: 'status', status: 'done', text: 'Done.' }]; window.__status = 'done'; window.__cites = { total: 3, bad: ['src/x.js:40-48'] }; localStorage.setItem('amv-run', JSON.stringify({ id, folder: 'site' })); window._amvRunsOpen(document.getElementById('brg-run-box'), null); }, ID);
  await page.waitForFunction(() => /cites/.test((document.getElementById('run-status') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
  const h = await page.evaluate(() => ({ t: document.getElementById('run-status').textContent, bad: document.getElementById('run-status').classList.contains('run-st-bad') }));
  /* (An earlier section's stand-in still reports edited tests, so only the
     sentence about citations is read here.) */
  ok(/^Finished\. .*Some file ranges its report cites are not in the files: src\/x\.js:40-48\.$/.test(h.t) && h.bad, 'named, and the line is marked', h);
  await page.evaluate(() => { window.__cites = null; });
}

section('A run the server no longer has is said as that');
{
  await page.evaluate((id) => { localStorage.setItem('amv-run', JSON.stringify({ id, folder: 'site' })); window.__events = null; }, ID);
  await page.evaluate(() => { window.__answers['/v1/runs/events'] = { status: 404, body: { error: 'not_found' } }; window._amvRunsOpen(document.getElementById('brg-run-box'), null); });
  await wait(500);
  const s = await page.evaluate(() => ({ head: document.getElementById('run-status').textContent, kept: localStorage.getItem('amv-run') }));
  ok(/no longer there/.test(s.head) && s.kept === null, 'it says so, and forgets it', s);
}

section('The saved copies panel is fetched on its first press, and draws');
{
  await page.evaluate(() => { localStorage.removeItem('amv-run'); window.__answers['/v1/computer/versions'] = { status: 200, body: { ok: true, current: { at: '2026-12-12T10:00:00Z' }, versions: [{ id: 'v1', at: '2026-12-11T10:00:00Z', bytes: 204800 }], state: {} } }; });
  await mountCard();
  ok(!(await page.evaluate(() => typeof window._wsCopiesLoad === 'function')), 'not in the page until asked for');
  await page.click('#brg-ws-ver');
  await page.waitForSelector('#brg-ws-vers [data-ws-back]', { timeout: 6000 }).catch(() => {});
  const t = await page.evaluate(() => ({ text: document.getElementById('brg-ws-vers').innerText, back: !!document.querySelector('#brg-ws-vers [data-ws-back="v1"]'), exp: document.getElementById('brg-ws-ver').getAttribute('aria-expanded') }));
  ok(/The five copies before it are kept/.test(t.text) && /200 KB/.test(t.text) && t.back && t.exp === 'true', 'the saved copies are listed with Put back', t);
}

section('What changed in an opened repository is asked of git, on the card');
{
  await page.evaluate(() => {
    CLOUD_REPO_STATE.open = { repo: 'me/app', ref: 'main', base: 'abc1234def', folder: 'repos/app', files: 3, tracked: true, skipped: [], skippedCount: 0 };
    /* git answers by what it is asked: since the copied commit, the files it has never seen, the commits made here, and what is not yet in one. */
    const A = { 'git diff --name-status': 'M\0src/a.js\0D\0old.txt\0', 'git ls-files --others': 'src/new.js\0', 'git log --format': '', 'git status': ' M src/a.js\0?? src/new.js\0 D old.txt\0' };
    window.__git = [];
    window.bridgeExec = async (cmd, o) => { window.__git.push({ cmd, cwd: o && o.cwd }); for (const [k, v] of Object.entries(A)) if (cmd.startsWith(k)) return { exitCode: 0, stdout: v }; return { exitCode: 0, stdout: '' }; };
    _cloudRepoPaint(document.querySelector('.conn-machine-b'));
  });
  await page.click('#brg-gh-what');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ st: document.getElementById('brg-gh-st').textContent, git: window.__git }));
  ok(r.st === '2 changed: src/a.js, src/new.js. 1 removed: old.txt. 3 not yet in a commit.' && r.git.some(g => g.cmd === 'git diff --name-status -z --no-renames abc1234def' && g.cwd === 'repos/app'), 'changed and removed files since the copied commit, from git in that folder, nothing sent', r);
  await page.evaluate(() => { window.bridgeExec = async (cmd) => ({ exitCode: 0, stdout: cmd.startsWith('git ls-files') ? '.amv-checkout.json\0' : '' }); });
  await page.click('#brg-gh-what'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.getElementById('brg-gh-st').textContent) === 'Nothing has changed since it was copied.', 'and says when nothing has');
}

ok(errors.length === 0, 'no page errors', errors);
await app.close();
report('a-job-handed-to-the-cloud-is-followed-and-stopped');
done();

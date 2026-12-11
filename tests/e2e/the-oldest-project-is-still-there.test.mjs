/* THE OLDEST PROJECT IS STILL THERE (Build 21 audit AMV21-18).

   Saving work sessions cut the list to 60, and a session is the work itself
   (a Dev project's files, a Lab's code), so the 61st save deleted the oldest
   project from the device without a word. Driven through the real save, a
   reload, and the real resume. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('75 saved projects, then a reload');
await page.evaluate(() => {
  _completeIntroLogin({ name: 'Rosa', email: 'rosa@amv.test', ini: 'R', provider: 'email' });
  const now = Date.now();
  _SESSIONS.length = 0;
  for (let i = 0; i < 75; i++) {
    _SESSIONS.push({ id: 'sx-' + i, kind: 'lab', title: 'Project ' + i, updated: now - (75 - i) * 60000,
      state: { lang: 'python', code: 'print("project ' + i + '")', files: [], chat: [] } });
  }
  _persistSessions();
});
await page.reload();
await page.waitForFunction(() => typeof _loadSessions === 'function', null, { timeout: 15000 });
const r = await page.evaluate(async () => {
  if (!(S.user && S.user.email)) _completeIntroLogin({ name: 'Rosa', email: 'rosa@amv.test', ini: 'R', provider: 'email' });
  _loadSessions();
  const oldest = _SESSIONS.find(s => s.id === 'sx-0');
  _sessResume('sx-0');
  await new Promise(x => setTimeout(x, 600));
  return { n: _SESSIONS.length, oldest: !!oldest, code: (typeof _LAB !== 'undefined' && _LAB.code) || '', tab: S.tab };
});
ok(r.n === 75, 'all 75 are still saved on the device', r.n);
ok(r.oldest, 'including the oldest');
/* Dec 10: a saved Lab session opens in Script, the code surface. */
ok(r.tab === 'script' && /project 0/.test(r.code), 'and the oldest reopens in Script with its own code', r);

section('Opening another build while one runs: offered "Stop and open", never a dead end (AMV21-19, partly)');
{
  const r = await page.evaluate(async () => {
    const now = Date.now();
    _SESSIONS.push({ id: 'dv-a', kind: 'dev', title: 'Build A', updated: now, state: { log: [{ role: 'user', text: 'Build A' }], lang: 'js', curCode: 'A' } });
    _SESSIONS.push({ id: 'dv-b', kind: 'dev', title: 'Build B', updated: now - 1, state: { log: [{ role: 'user', text: 'Build B' }], lang: 'js', curCode: 'B' } });
    _sessResume('dv-a'); await new Promise(x => setTimeout(x, 400));
    _DEV.busy = true; _DEV.stop = false;
    let asked = null;
    window.confirmDestructive = (t, b, fn, o) => { asked = { t, o }; fn(); return true; };
    /* The running turn notices Stop and settles a moment later. */
    const settle = setInterval(() => { if (_DEV.stop === true) { _DEV.busy = false; clearInterval(settle); } }, 50);
    _sessResume('dv-b');
    for (let i = 0; i < 60 && _activeSession.dev !== 'dv-b'; i++) await new Promise(x => setTimeout(x, 50));
    return { asked, active: _activeSession.dev, code: _DEV.curCode };
  });
  ok(r.asked && /Stop the build/.test(r.asked.t) && r.asked.o && /Stop and open/.test(r.asked.o.confirm), 'the person is offered Stop and open', r.asked);
  ok(r.active === 'dv-b' && r.code === 'B', 'and once the running build has stopped, the other project opens with its own work', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-oldest-project-is-still-there') > 0) process.exitCode = 1;
done();

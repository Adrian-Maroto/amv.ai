/* THE WORKSPACE SHOWS WHAT BROKE, AND WHAT IS NEXT (owner, Nov 24: "like a
   coding agent - the running text on the left, the preview, bugs and
   suggestions on the right").

   Problems come from the app itself: the preview frame passes each uncaught
   error, failed promise and console.error to AMV, which accepts them only
   from that frame and shows them as text. Next steps are asked for - they
   are AMV reading the project, which is a message - never invented. Held:
     · an error thrown by the running app is on the Problems tab, counted;
     · a message pretending to be one, from anywhere else, is not;
     · Fix this sends the error to AMV as the next message;
     · a new page starts with no problems;
     · Next steps shows nothing until asked, then three suggestions that each
       go into the box, and says what asking costs;
     · a change that ends with the app broken says so in the conversation -
       once, with the full count - and a clean one, or an old error the
       change never touched, says nothing.

   Dec 11 (owner): a Coding session shows Preview, Code, Download and GitHub
   only, so the Problems and Next steps tabs - and Fix this on them - are
   gone. What the app reports is still caught (and the agent's own repair
   pass reads it), and a change that broke the app still says so in the
   conversation, now with the error itself and what to do. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 } });
const { page, errors } = app;
await page.waitForTimeout(500);

const BROKEN = `<!doctype html><html><body><h1 id="h">app</h1><script>
  console.error('Could not load the scores');
  Promise.reject(new Error('fetch failed'));
  setTimeout(function(){ undefinedFunction(); }, 50);
</scr` + `ipt></body></html>`;

section('The running app reports what went wrong');
await page.evaluate((html) => {
  document.querySelectorAll('.cc-banner').forEach(b => b.remove());
  _DEV.log = [{ role: 'user', text: 'a scoreboard' }, { role: 'sys', text: 'built' }];
  _devSetFile('index.html', html, 'html');
  setTab('dev'); renderCodeView();
}, BROKEN);
await page.waitForFunction(() => (typeof _DEV !== 'undefined' && (_DEV.problems || []).length >= 3), null, { timeout: 10000 }).catch(() => {});
const p1 = await page.evaluate(() => ({ list: (_DEV.problems || []).map(p => p.m), tab: (document.getElementById('dev-tab-prob') || {}).textContent, head: (document.querySelector('.dev-tx-b[data-tx="problems"]') || {}).textContent }));
ok(p1.list.some(m => /Could not load the scores/.test(m)), 'a console.error from the app', p1.list);
ok(p1.list.some(m => /fetch failed/.test(m)), 'a failed promise', p1.list);
ok(p1.list.some(m => /undefinedFunction/.test(m)), 'and an uncaught error', p1.list);
ok(await page.evaluate(() => !document.getElementById('dev-tab-prob') && !document.querySelector('.dev-tx-b[data-tx="problems"]')), 'and there is no Problems tab to count them on (Dec 11)');

section('Only the preview frame can report one');
await page.evaluate(() => { window.postMessage({ __amv: 'preview-error', m: 'forged from the page' }, '*'); });
await page.waitForTimeout(300);
ok(await page.evaluate(() => !(_DEV.problems || []).some(p => /forged/.test(p.m))), 'a message from anywhere else is ignored');

section('A new page starts with no problems');
await page.evaluate(() => { try { _devProblemsReset(); } catch (e) {} });
ok(await page.evaluate(() => (_DEV.problems || []).length === 0), 'the list is clear for the next page');
ok(await page.evaluate(() => !document.getElementById('dev-tab-next')), 'and there is no Next steps tab (Dec 11)');

section('A change that leaves the app broken says so in the conversation');
const notes = () => page.evaluate(() => ({ log: _DEV.log.filter(m => m.role === 'sys' && /After this change/.test(m.text)).map(m => m.text),
  shown: [...document.querySelectorAll('.dev-msg-sys')].map(e => e.textContent).filter(t => /After this change/.test(t)) }));
const turn = (html) => page.evaluate((h) => { _devBusy(true); _devSetFile('index.html', h, 'html');
  _previewMount(document.getElementById('dev-prev-body'), h, 'dev-prev-frame'); _devBusy(false); }, html);
await page.evaluate(() => { setTab('dev'); renderCodeView(); });
await page.waitForTimeout(300);
await turn('<!doctype html><p>fine</p>');
await page.waitForTimeout(900);
ok((await notes()).log.length === 0, 'a change that runs clean adds nothing', await notes());
await turn(BROKEN);
await page.waitForFunction(() => _DEV.log.some(m => m.role === 'sys' && /reported 3 problems/.test(m.text)), null, { timeout: 8000 }).catch(() => {});
const t1 = await notes();
ok(t1.log.length === 1 && /reported 3 problems/.test(t1.log[0]), 'one note, with every problem the page reported', t1.log);
ok(t1.shown.length === 1 && /the first: .*Ask AMV to fix them\./.test(t1.shown[0]) && !/Problems tab/.test(t1.shown[0]), 'shown in the conversation with the first error, saying what to do - never pointing at a tab that is gone', t1.shown);
/* A turn that changes nothing new while an old error stays quiet is not news. */
await page.evaluate(() => { _devBusy(true); _devBusy(false); });
await page.waitForTimeout(900);
ok((await notes()).log.length === 1, 'a later turn does not repeat an old error', (await notes()).log);

section('No JavaScript errors from AMV');
/* The app under test throws on purpose, inside its sandboxed frame; those are
   the problems this file is about. Anything else is AMV's own. */
const own = errors.filter(e => !/fetch failed|undefinedFunction|Could not load the scores/.test(String(e)));
ok(own.length === 0, 'zero uncaught errors from AMV itself', own);

report();
await app.close();
done();

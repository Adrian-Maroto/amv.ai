/* CODING READS LIKE A CHAT (owner, Dec 12: "it should just be like you and a
   chat - you see that it's working, then the preview changes at the end").
   A turn is what AMV says while it works, in order, with the steps between
   remarks folded under one quiet line each ("Ran 3 commands ›"):
     · folds start closed - no report after every run;
     · a fold opens by itself only when something needs the person: a step
       that failed, or changes waiting to be applied;
     · what the person typed while it worked shows where it joined, visible;
     · a fold somebody opened stays open when the transcript redraws;
     · on a phone the conversation stays on screen after the first reply. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const app = await bootApp({ viewport: { width: 390, height: 844 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._wsNew('script');
  for (let k = 0; k < 80 && !(typeof _devSetFile === 'function' && document.getElementById('dev-shell')); k++) await new Promise(x => setTimeout(x, 50));
  _devSetFile('index.html', '<h1>Brew</h1>', 'html'); _DEV.atHome = false;
  _DEV.log.push({ role: 'user', text: 'Make the header bolder.' });
  _DEV.log.push({ role: 'ai', text: 'Done. The header is bolder.',
    steps: [{ name: 'read_file', input: { path: 'style.css' }, ok: true }, { name: 'write_file', input: { path: 'style.css' }, ok: true }, { name: '_joined', input: {}, ok: true, detail: 'and <b>blue</b> too' }, { name: 'run_command', input: { command: 'npm test' }, ok: true }],
    said: [{ at: 0, text: 'Looking at how the header is styled.' }, { at: 1, text: 'Changing the weight in style.css.' }, { at: 4, text: 'Done. The header is bolder.' }] });
  _devRenderLog();
  await new Promise(x => setTimeout(x, 300));
});
const turn = () => page.evaluate(() => [...document.querySelector('#dev-log .dev-msg-ai:last-child').children].map(c => c.matches('details') ? 'FOLD:' + c.querySelector('summary').textContent + (c.open ? ':open' : '') : c.classList.contains('ags-joined') ? 'JOINED:' + c.textContent : 'SAID:' + c.textContent.trim()));

section('What it says, in order, with the steps folded between');
{
  const t = await turn();
  ok(JSON.stringify(t) === JSON.stringify(['SAID:Looking at how the header is styled.', 'FOLD:Read 1 file', 'SAID:Changing the weight in style.css.', 'FOLD:Changed 1 file', 'JOINED:and <b>blue</b> too', 'FOLD:Ran 1 command', 'SAID:Done. The header is bolder.']), 'remarks and quiet fold lines, the way it happened, the last word said once', t);
  ok(await page.evaluate(() => document.querySelectorAll('#dev-log .ags-joined b').length) === 0, 'what the person typed is shown as text');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('dev-log').closest('.dev-chat-pane') || document.getElementById('dev-log')).display) !== 'none', 'and on a phone the conversation is on screen after the reply');
  if (SHOTS) for (const [n, light] of [['phone-dark', false], ['phone-light', true]]) { await page.evaluate((l) => document.body.classList.toggle('light', l), light); await page.waitForTimeout(200); await page.screenshot({ path: SHOTS + '/chatlike-' + n + '.png' }); }
  await page.evaluate(() => document.body.classList.remove('light'));
}

section('A fold opens by itself only when something needs the person');
{
  const t = await page.evaluate(() => {
    _DEV.log.push({ role: 'ai', text: 'The tests fail.', steps: [{ name: 'run_command', input: { command: 'npm test' }, ok: false }] });
    _devRenderLog();
    const f = document.querySelector('#dev-log .dev-msg-ai:last-child details.dev-fold');
    return { open: f.open, sum: f.querySelector('summary').textContent, bad: f.classList.contains('dev-fold-bad') };
  });
  ok(t.open && t.bad && t.sum === 'Ran 1 command · 1 did not work', 'a step that failed: open, and said', t);
  const closed = await page.evaluate(() => [...document.querySelectorAll('#dev-log details.dev-fold')].slice(0, 3).map(d => d.open));
  ok(closed.every(x => !x), 'the others stay closed', closed);
}

section('A fold somebody opened stays open through a redraw');
{
  await page.click('#dev-log details.dev-fold >> nth=0 >> summary');
  await page.evaluate(() => _devRenderLog());
  ok(await page.evaluate(() => document.querySelector('#dev-log details.dev-fold').open), 'still open after the transcript redrew');
  /* The browser says a fold was opened a moment AFTER it opens. A redraw in
     that moment (one comes with every streamed word) must not close it. */
  const same = await page.evaluate(() => { const d = document.querySelectorAll('#dev-log details.dev-fold')[1]; d.open = true; _devRenderLog(); return document.querySelectorAll('#dev-log details.dev-fold')[1].open; });
  ok(same, 'opened and redrawn in the same instant, it stays open');
  const inside = await page.evaluate(() => document.querySelector('#dev-log details.dev-fold .ags-step').textContent);
  ok(/style\.css/.test(inside), 'and it holds the step itself', inside);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('coding-reads-like-a-chat') > 0) process.exitCode = 1;
done();

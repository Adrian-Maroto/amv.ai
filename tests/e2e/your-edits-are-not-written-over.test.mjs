/* YOUR EDITS ARE NOT WRITTEN OVER (Dec 12; research register F025, F028:
   "atomic patch with conflict check", "user changes preserved").
   A proposed change waits for Apply. Before, Apply wrote the proposal over
   whatever was there, and Undo returned to the moment it was PROPOSED - so an
   edit made in between was lost twice over. Held:
     · with nothing changed since, Apply applies and asks nothing;
     · a file you changed since is named before anything is written, and
       Cancel (focused) keeps your edit;
     · Apply anyway applies, and Undo brings your edit back, not the original;
     · an edit to a file the proposal does not touch is never undone by it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 } });
const { page, errors } = app;

/* Since Dec 12 a turn reads like a chat: its steps and changes sit behind one
   quiet line ("Ran 1 command, changed 2 files ›"). A person presses that line
   to reach Undo, Restore or Changes - and so does this test, before a click. */
{ const _click = page.click.bind(page);
  page.click = async (sel, o) => { await page.evaluate(() => document.querySelectorAll('#dev-log details.dev-fold:not([open]) > summary').forEach(s => s.click())); return _click(sel, o); }; }
const stage = () => page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('script'); for (let i = 0; i < 60 && typeof renderCodeView !== 'function'; i++) await new Promise(x => setTimeout(x, 50));
  renderCodeView();
  _DEV.project = {}; _DEV.log = [{ role: 'user', text: 'a title' }];
  _devSetFile('index.html', '<h1>Original</h1>', 'html'); _devSetFile('notes.md', 'first notes', 'md');
  const before = _devSnapshot(), proposed = Object.assign({}, before, { 'index.html': '<h1>Proposed</h1>' });
  const id = _devStageTurn(before, proposed, [{ path: 'index.html', body: '<h1>Proposed</h1>' }]);
  _DEV.log.push({ role: 'ai', text: 'A new title.', changes: _devChangeSet(before, proposed), chgId: id });
  _devRenderLog();
  return id;
});
const file = (p) => page.evaluate((p) => (_DEV.project[p] || {}).content, p);
const dialog = () => page.evaluate(() => { const y = document.getElementById('cfm-yes'); return y ? { text: document.getElementById('ovr').textContent, focus: document.activeElement && document.activeElement.id } : null; });

section('Nothing changed since: Apply applies and asks nothing');
{
  await stage();
  await page.click('#dev-log [data-dvc-apply]');
  await page.waitForTimeout(300);
  ok(!(await dialog()) && await file('index.html') === '<h1>Proposed</h1>', 'applied, with no question', await file('index.html'));
}

section('A file you changed since is named, and Cancel keeps your edit');
{
  await stage();
  await page.evaluate(() => _devSetFile('index.html', '<h1>Mine</h1>'));
  await page.click('#dev-log [data-dvc-apply]');
  await page.waitForSelector('#cfm-yes', { timeout: 3000 });
  const d = await dialog();
  ok(/You changed this since AMV proposed it/.test(d.text) && /index\.html/.test(d.text), 'the file is named before anything is written', d.text.slice(0, 160));
  ok(d.focus === 'cfm-no', 'with Cancel ready, not Apply', d.focus);
  ok(await file('index.html') === '<h1>Mine</h1>', 'nothing has been written yet');
  await page.click('#cfm-no');
  await page.waitForTimeout(200);
  ok(await file('index.html') === '<h1>Mine</h1>' && await page.evaluate(() => !!document.querySelector('#dev-log [data-dvc-apply]')), 'Cancel keeps your edit, and the proposal still waits');
}

section('Apply anyway applies; Undo brings back your edit, and leaves other files alone');
{
  await page.evaluate(() => _devSetFile('notes.md', 'notes I wrote meanwhile'));
  await page.click('#dev-log [data-dvc-apply]');
  await page.waitForSelector('#cfm-yes', { timeout: 3000 });
  await page.click('#cfm-yes');
  await page.waitForTimeout(400);
  ok(await file('index.html') === '<h1>Proposed</h1>', 'applied', await file('index.html'));
  await page.click('#dev-log [data-dvc-undo]');
  await page.waitForTimeout(300);
  ok(await file('index.html') === '<h1>Mine</h1>', 'Undo brings back your edit, not the original', await file('index.html'));
  ok(await file('notes.md') === 'notes I wrote meanwhile', 'and a file the proposal did not touch keeps what you wrote', await file('notes.md'));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('your-edits-are-not-written-over') > 0) process.exitCode = 1;
done();

/* THE CURSOR STAYS WHERE THE PERSON PUT IT (Dec 23).

   A window puts the cursor in its first field a moment after it opens. On a busy machine that
   moment came late, after somebody had pressed into another field and begun to type - and the
   rest of their words went into the first one: a letter's text ended up in its title, and the
   letter that was sent was the old one. Held here, for each window that does this: a field chosen
   before that moment keeps the cursor and every word typed into it, and a window nobody has
   touched still puts the cursor where one begins. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'crew', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
await page.waitForFunction(() => typeof window.apvEdit === 'function' || document.querySelector('#mc-cmd-input'), null, { timeout: 15000 });
await page.evaluate(async () => { await _loadCrewView();
  store('amv_approvals', [{ id: 'd1', title: 'Boiler note', at: Date.now(), action: 'draft', result: { type: 'doc', title: 'Boiler note', body: 'The boiler is fixed.' }, preview: 'The boiler is fixed.' }]);
  try { _cwSaveApprovals([{ id: 'd1', title: 'Boiler note', at: Date.now(), actionType: 'draft', result: { type: 'doc', title: 'Boiler note', body: 'The boiler is fixed.' }, preview: 'The boiler is fixed.' }]); } catch (e) {}
  _saveSched([{ id: 's1', goal: 'Read the news', freq: 'daily', sched: { cad: 'daily', hour: 8, minute: 0 }, next: Date.now() + 864e5, active: true }]); });

const WINDOWS = [
  { name: 'a draft', open: () => apvEdit('d1'), other: '#ape-body', first: '#ape-title' },
  { name: 'a scheduled job', open: () => _schedEdit('s1'), other: '#sce-cad', first: '#sce-goal' },
  { name: 'feedback', open: () => openFeedback('bug'), other: '#fb-email', first: '#fb-text' },
  { name: 'a saved prompt with blanks', open: () => openTemplateForm({ title: 'T', text: 'Write to [NAME] about [TOPIC]' }), other: '#tpl-1', first: '#tpl-0' },
  { name: 'a new password', open: () => { _RESET.step = 3; _renderForgot(); }, other: '#fp-pw2', first: '#fp-pw' },
];
const at = () => page.evaluate(() => { const a = document.activeElement; return a && a.id ? '#' + a.id : a && a.tagName; });
for (const w of WINDOWS) {
  section('The window of ' + w.name);
  await page.evaluate(() => closeOvr()); await page.waitForTimeout(80);
  /* Opened, and the other field pressed at once - before the window's own moment. */
  await page.evaluate(([src, other]) => { (0, eval)('(' + src + ')')(); document.querySelector(other).focus(); }, [String(w.open), w.other]);
  await page.waitForTimeout(180);
  ok(await at() === w.other, 'a field somebody pressed keeps the cursor', { at: await at(), pressed: w.other });
  await page.evaluate(() => closeOvr()); await page.waitForTimeout(80);
  await page.evaluate((src) => { (0, eval)('(' + src + ')')(); }, String(w.open));
  await page.waitForTimeout(180);
  ok(await at() === w.first, 'and one nobody touched begins in its first field', { at: await at(), first: w.first });
}

section('The words go where they were typed');
await page.evaluate(() => closeOvr()); await page.waitForTimeout(80);
await page.evaluate(() => { apvEdit('d1'); const b = document.getElementById('ape-body'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); });
await page.keyboard.type(' The bill is 95.', { delay: 8 });
const f = await page.evaluate(() => ({ title: document.getElementById('ape-title').value, body: document.getElementById('ape-body').value }));
ok(f.title === 'Boiler note' && f.body === 'The boiler is fixed. The bill is 95.', 'typed at once, all of it is in the text and none in the title', f);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
if (report('the-cursor-stays-where-it-was-put') > 0) process.exitCode = 1;
await app.close();
done();

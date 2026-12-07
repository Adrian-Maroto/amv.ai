/* THE SPENDING METER SAYS THE CURRENT AMOUNTS (Build 21 audit AMV21-62).

   The bar under "Spent this month" was an image whose name was written once,
   when the screen was drawn; a refresh moved the bar and the visible numbers
   but a screen reader still heard the old amounts. Drawn at $10 of $50, then
   the account's figures arrive as $20 of $75 without the screen being drawn
   again: the accessibility tree must say what the screen says. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const r = await page.evaluate(async () => {
  const month = AMVSpend._sync(AMVSpend.cfg()).month;
  AMVSpend.save(Object.assign(AMVSpend.cfg(), { monthlyCap: 50, spent: 10, month }));
  let release; const gate = new Promise(r => { release = r; });
  AMVSpend.serverBacked = () => true;
  AMVSpend.pull = async () => { await gate; AMVSpend.save(Object.assign(AMVSpend.cfg(), { monthlyCap: 75, spent: 20, month })); };
  setTab('spend');
  for (let i = 0; i < 60 && !document.getElementById('spx-meter'); i++) await new Promise(x => setTimeout(x, 100));
  const m = document.getElementById('spx-meter');
  const before = { role: m.getAttribute('role'), text: m.getAttribute('aria-valuetext'), now: m.getAttribute('aria-valuenow'), max: m.getAttribute('aria-valuemax'), shown: document.getElementById('spx-spent').textContent + ' ' + document.getElementById('spx-of').textContent };
  release(); await new Promise(x => setTimeout(x, 400));
  const after = { same: document.getElementById('spx-meter') === m, text: m.getAttribute('aria-valuetext'), now: m.getAttribute('aria-valuenow'), max: m.getAttribute('aria-valuemax'), shown: document.getElementById('spx-spent').textContent + ' ' + document.getElementById('spx-of').textContent };
  return { before, after };
});
section('Before and after the account\'s figures arrive');
ok(r.before.role === 'meter' && /10/.test(r.before.text) && /50/.test(r.before.text) && r.before.now === '10' && r.before.max === '50', 'drawn: a meter at $10 of $50', r.before);
ok(r.after.same, 'the screen was not drawn again', r.after);
ok(/20/.test(r.after.text) && /75/.test(r.after.text) && r.after.now === '20' && r.after.max === '75', 'refreshed: the meter says $20 of $75', r.after);
ok(/20/.test(r.after.shown) && /75/.test(r.after.shown), 'the same as the visible numbers', r.after.shown);

const ax = await page.locator('#spx-meter').evaluate(el => el.getAttribute('aria-valuetext'));
ok(/20/.test(ax) && !/10\.00/.test(ax), 'nothing of the old amount is left in its name', ax);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-spending-meter-says-the-current-amounts') > 0) process.exitCode = 1;
done();

/* HANDOFF'S FIELDS CARRY THEIR LABELS (Build 21 audit AMV21-26).

   The visible labels for the title, the work and the recipient were siblings
   of their fields with nothing joining them, so a screen reader named each
   field by its placeholder, and pressing a label did nothing. Measured from
   the browser's own accessibility tree, and by pressing each label. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(async () => { setTab('handoff'); for (let i = 0; i < 80 && !document.getElementById('ho-to'); i++) await new Promise(r => setTimeout(r, 100)); });

section('Each field is named by its visible label');
for (const [label, id] of [['What are you handing off?', 'ho-title'], ['The work', 'ho-ctx'], ['Hand off to', 'ho-to']]) {
  const found = await page.getByLabel(label, { exact: true }).evaluate(el => el.id).catch(() => null);
  ok(found === id, '"' + label + '" names #' + id, found);
}
const desc = await page.evaluate(() => { const el = document.getElementById('ho-ctx'); const d = document.getElementById(el.getAttribute('aria-describedby') || ''); return d ? d.textContent.trim().slice(0, 40) : null; });
ok(desc && /Whatever the next person/.test(desc), 'and the work\'s longer instructions describe it', desc);

section('Pressing a label puts the cursor in its field');
for (const [label, id] of [['What are you handing off?', 'ho-title'], ['Hand off to', 'ho-to']]) {
  await page.locator('label', { hasText: label }).first().click();
  const f = await page.evaluate(() => document.activeElement && document.activeElement.id);
  ok(f === id, 'pressing "' + label + '" focuses #' + id, f);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('handoff-fields-carry-their-labels') > 0) process.exitCode = 1;
done();

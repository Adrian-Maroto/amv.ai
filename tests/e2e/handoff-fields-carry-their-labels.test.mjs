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

section('A note\'s preview is cut on its own text, never on escaped markup (AMV21-29)');
{
  const r = await page.evaluate(() => {
    const short = 'Q3 & Q4 <draft> - R&D notes & tasks & more & more & more & x';
    const long = '日本語のメモ 😀 '.repeat(40);
    const box = document.createElement('div'); box.innerHTML = escH(_hoExcerpt(short));
    const box2 = document.createElement('div'); box2.innerHTML = escH(_hoExcerpt(long));
    return { short, shortOut: box.textContent, longOut: box2.textContent, longLen: Array.from(box2.textContent).length, lone: /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(box2.textContent) };
  });
  ok(r.shortOut === r.short, 'a short note with & and < comes back whole', r.shortOut);
  ok(r.longOut.endsWith('…') && r.longLen <= 181, 'a long multilingual note is cut at the documented 180 characters, with an ellipsis', r.longLen);
  ok(!r.lone, 'and no emoji is split in half');
}

section('An incoming handoff\'s buttons fit a 320-pixel screen (AMV21-34)');
{
  await page.setViewportSize({ width: 320, height: 640 });
  const r = await page.evaluate(async () => {
    store('amv_handoffs_in', [{ id: 'ho-w', title: 'Finish the quarterly report introduction', context: 'The draft is below.', from: 'teammate.with.a.long.address@example.com', when: 'now', status: 'open' }]);
    /* Since Dec 11 the form is the page and the lists are behind My handoffs. */ S._hoView = 'mine'; setTab('chat'); setTab('handoff'); await new Promise(x => setTimeout(x, 500));
    const acts = [...document.querySelectorAll('.ho-act')];
    const over = acts.flatMap(a => [...a.querySelectorAll('button')]).filter(b => b.getBoundingClientRect().right > innerWidth + 1).map(b => b.textContent.trim());
    return { rows: acts.length, over, scroll: document.documentElement.scrollWidth > innerWidth };
  });
  ok(r.rows > 0 && r.over.length === 0 && !r.scroll, 'every button stays on the screen, and nothing scrolls sideways', r);
  await page.setViewportSize({ width: 1280, height: 800 });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('handoff-fields-carry-their-labels') > 0) process.exitCode = 1;
done();

/* A TEXT PUT IN THE BOX HAS ITS WHOLE WIDTH (Dec 23).

   The message box holds one line beside its buttons, and gives a longer text the whole width
   above them. It remembered its one-line height from the first time it was measured - so a box
   filled before it was ever empty (a ready-made task, a question brought from another screen, a
   draft put back) took its own fourteen lines for one, and on a phone stood them in a column 115
   pixels wide between the buttons. One line is worked out now. And the plan line at the top of
   the same screen ends before the icons in every language, with the way to a bigger plan whole. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
const box = () => page.evaluate(() => { const t = document.getElementById('mta').getBoundingClientRect(), c = document.getElementById('cib').getBoundingClientRect(), s = document.getElementById('snd').getBoundingClientRect();
  return { text: Math.round(t.width), box: Math.round(c.width), under: s.top >= t.bottom - 2, tall: document.getElementById('cib').classList.contains('cib-tall') }; });

for (const [w, where] of [[390, 'a phone'], [820, 'a tablet'], [1280, 'a computer']]) {
  section('A ready-made task, on ' + where);
  await page.setViewportSize({ width: w, height: 844 });
  await page.evaluate(() => { setTab('chat'); setTab('tasks'); });
  await page.waitForFunction(() => document.querySelectorAll('#tk2-body .tk-row').length > 5, null, { timeout: 30000 });
  /* The longest one there is. */
  const n = await page.evaluate(() => { const id = Object.keys(_TASK_PROMPTS).filter(k => /^cw-/.test(k)).sort((a, b) => _TASK_PROMPTS[b].length - _TASK_PROMPTS[a].length)[0]; launchTask(id); return _TASK_PROMPTS[id].length; });
  await page.waitForFunction((k) => document.getElementById('mta')?.value.length === k, n, { timeout: 8000 });
  await page.waitForTimeout(200);
  const b = await box();
  ok(b.tall && b.under && b.text > b.box * 0.85, 'the text has the box’s width, with the buttons under it', b);
  await page.evaluate(() => { const t = document.getElementById('mta'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(150);
  const e = await box();
  ok(!e.tall && !e.under, 'and emptied, it is one line beside its buttons again', e);
}

section('A few words stay beside the buttons, however they got there');
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => { openFreshChat(); const t = document.getElementById('mta'); t.value = 'hello'; fitChatComposer(t); });
const few = await box();
ok(!few.tall && !few.under, 'one short word is one line', few);

section('The plan line ends before the icons, in every language');
for (const width of [320, 360, 390]) {
  await page.setViewportSize({ width, height: 800 });
  const bad = [];
  for (const l of ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'id', 'bn', 'ur', 'tr', 'vi', 'it', 'ko', 'ta']) {
    const r = await page.evaluate(async (c) => {
      await _setLanguage(c); if (c !== 'en') await _i18nLoadPack(c); setTab('tasks'); setTab('chat'); await new Promise(x => setTimeout(x, 120));
      const plan = document.getElementById('cv-plan'), a = plan.getBoundingClientRect(), up = document.querySelector('.cv-plan-up'), u = up.getBoundingClientRect(), b = document.querySelector('.cv-modes').getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl', g = document.elementFromPoint(u.left + u.width / 2, u.top + u.height / 2);
      return { shown: !plan.hidden, gap: Math.round(rtl ? a.left - b.right : b.left - a.right), whole: u.left >= a.left - 1 && u.right <= a.right + 1 && u.top >= a.top - 1 && u.bottom <= a.bottom + 1, press: g === up, low: __under(u.height, 44) ? Math.round(u.height) : 0, t: up.textContent };
    }, l);
    if (!r.shown || r.gap < 0 || !r.whole || !r.press || r.low) bad.push([l, r]);
  }
  ok(!bad.length, 'at ' + width + ' wide: clear of the icons, whole, and pressed where it is seen', bad);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
if (report('a-text-put-in-the-box-has-its-whole-width') > 0) process.exitCode = 1;
await app.close();
done();

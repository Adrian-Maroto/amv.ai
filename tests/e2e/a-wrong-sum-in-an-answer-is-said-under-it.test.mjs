/* A WRONG SUM IN AN ANSWER IS SAID UNDER IT (CHAT-AUDIT finding 17).

   In the real chat: a finished answer that writes out arithmetic or a
   weekday that is wrong gets one small line under it saying the right
   figure; a right answer, a sum inside code, a sum that is wrong on purpose
   and an answer still being written get nothing. The line is in the
   person's language, is the muted small text the other notes use (not a
   box), and is drawn in dark, light and on a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import fs from 'fs';

const OUT = process.env.AMV_SHOTS || '';
const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;

const ANSWERS = [
  ['How many loaves for the week?', 'You bake 12 trays of 15, so 12 × 15 = 170 loaves for the week.'],
  ['And the flour?', 'Each loaf takes 0.5 kg, so 180 × 0.5 = 90 kg of flour.'],
  ['Show it as code', 'Here it is:\n\n```js\nconst total = 12 * 15; // 12 × 15 = 170\n```'],
  ['What is the classic wrong sum?', 'In 1984, Winston writes 2 + 2 = 5 to show he has given in.'],
  ['When is the launch?', 'The launch is on Wednesday, March 3, 2026, at nine.'],
  ['The shopping list?', '| Item | Qty | Cost |\n|---|---|---|\n| Bread | 2 | $4.00 |\n| Milk | 1 | $1.50 |\n| Total | 3 | $6.50 |'],
  ['How far is the delivery run?', 'The route is 5 miles (10 km) each way.'],
];
const draw = (streamingLast) => page.evaluate(([answers, streamingLast]) => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
  const c = newConvObj('Bakery week');
  c.msgs = [];
  answers.forEach(([q, a]) => { c.msgs.push({ r: 'u', c: q }); c.msgs.push({ r: 'a', c: a }); });
  if (streamingLast) { c.msgs.push({ r: 'u', c: 'And the butter?' }); c.msgs.push({ r: 'a', c: 'That is 4 × 25 = 90 blocks so', streaming: true }); }
  S.convs = [c]; S.cur = c.id; renderHist(); renderChatMsgs();
}, [ANSWERS, streamingLast]);
const lines = () => page.evaluate(async () => {
  for (let i = 0; i < 60 && !window._ansCheck; i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 300));
  return [...document.querySelectorAll('.mb.ai')].map(b => { const n = b.nextElementSibling; return n && n.classList.contains('ai-chk') ? n.textContent : ''; });
});

section('Only the wrong ones get a line, with the right figure');
{
  await draw(false);
  const l = await lines();
  ok(l.length === ANSWERS.length, 'every answer is on screen', l.length);
  ok(l[0] === 'Check: 12 × 15 is 180, not 170.', 'a wrong sum: what it is and what was written', l[0]);
  ok(l[1] === '', 'a right sum: nothing', l[1]);
  ok(l[2] === '', 'a sum inside code: nothing', l[2]);
  ok(l[3] === '', 'a sum that is wrong on purpose: nothing', l[3]);
  ok(/March 3, 2026 is a Tuesday, not a Wednesday/.test(l[4]), 'a wrong weekday: the day it really is', l[4]);
  ok(l[5] === 'Check: the Cost column adds up to $5.50, not $6.50.', 'a table whose Total row is wrong: the column and what it adds up to', l[5]);
  ok(l[6] === 'Check: 5 miles is 8.05 km, not 10 km.', 'a wrong conversion: what it really is', l[6]);
  const look = await page.evaluate(() => { const n = document.querySelector('.ai-chk'); const cs = getComputedStyle(n); return { size: parseFloat(cs.fontSize), text: parseFloat(getComputedStyle(n.closest('.mb') || n.parentElement).fontSize), border: cs.borderTopWidth, bg: cs.backgroundColor, tag: n.tagName }; });
  ok(look.size <= look.text * 0.9 && look.size >= 11 && look.border === '0px' && /rgba\(0, 0, 0, 0\)|transparent/.test(look.bg), 'one small line, no box', look);
}

section('An answer still being written is not checked until it is finished');
{
  await draw(true);
  const l = await lines();
  ok(l[l.length - 1] === '', 'nothing under the answer that is still arriving', l[l.length - 1]);
  await page.evaluate(() => { const c = S.convs[0]; const m = c.msgs[c.msgs.length - 1]; m.c = 'That is 4 × 25 = 90 blocks.'; delete m.streaming; renderChatMsgs(); });
  const done2 = await lines();
  ok(done2[done2.length - 1] === 'Check: 4 × 25 is 100, not 90.', 'and once it is finished, it is', done2[done2.length - 1]);
}

section('It reads in dark, in light, and on a phone');
{
  for (const [theme, w, h] of [['dark', 1280, 860], ['light', 1280, 860], ['dark', 390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((t) => _themeApply(t), theme);
    const isLight = await page.evaluate(() => document.body.classList.contains('light'));
    ok(isLight === (theme === 'light'), theme + ': the page is really in ' + theme, isLight);
    await draw(false);
    await lines();
    const r = await page.evaluate(() => {
      const n = document.querySelector('.ai-chk'); n.scrollIntoView({ block: 'center' });
      const b = n.getBoundingClientRect(); const cs = getComputedStyle(n);
      const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = ([r, g, bb]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bb); };
      let el = n, bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(el).backgroundColor; el = el.parentElement; }
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) bg = getComputedStyle(document.body).backgroundColor;
      const a = lum(rgb(cs.color)), c = lum(rgb(bg)); const ratio = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
      return { inside: b.left >= 0 && b.right <= innerWidth + 1, w: Math.round(b.width), ratio: +ratio.toFixed(2) };
    });
    ok(r.inside, theme + ' at ' + w + 'px: the line fits the screen', r);
    ok(r.ratio >= 4.5, theme + ' at ' + w + 'px: it reads (contrast at least 4.5:1)', r);
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: `${OUT}/check-${theme}-${w}.png` }); }
  }
}

section('In the person’s language');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_lang', 'es'); document.documentElement.setAttribute('lang', 'es');
    try { _i18nRoots().forEach(x => _restoreI18nDOM(x)); } catch (e) {}
    _translateUI();
    for (let i = 0; i < 50 && !_i18nPackHave('es'); i++) await new Promise(s => setTimeout(s, 100));
    document.querySelectorAll('.mb.ai').forEach(b => delete b.dataset.chk);
    renderChatMsgs();
    await new Promise(s => setTimeout(s, 500));
    return [...document.querySelectorAll('.ai-chk')].map(n => n.textContent);
  });
  ok(r.includes('Comprobación: 12 × 15 es 180, no 170.'), 'the sum, in Spanish', r);
  ok(r.some(t => /^Comprobación: el 3 de marzo de 2026 es martes, no miércoles\.$/.test(t)), 'and the date and weekdays in Spanish', r);
  await page.evaluate(async () => { saveStr('amv_lang', 'en'); document.documentElement.setAttribute('lang', 'en'); try { _i18nRoots().forEach(x => _restoreI18nDOM(x)); } catch (e) {} _translateUI(); });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-wrong-sum-in-an-answer-is-said-under-it') > 0) process.exitCode = 1;
done();

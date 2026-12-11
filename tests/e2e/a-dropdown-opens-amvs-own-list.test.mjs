/* A DROPDOWN OPENS AMV'S OWN LIST (owner, Dec 11: the model and settings
   popups "should look like AMV, not the main MacBook thing"). On a computer a
   <select> opens select-menu.js's list instead of the system's; the select is
   untouched - its value and change event are what everything already reads.
   A phone keeps the system picker. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  const s = document.createElement('select'); s.id = 't-sel'; s.setAttribute('aria-label', 'Test choice');
  s.style.cssText = 'position:fixed;left:40px;top:120px;z-index:9000';
  [['a', 'Apple'], ['b', 'Banana', true], ['c', 'Cherry'], ['d', 'Date']].forEach(([v, t, off]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (off) o.disabled = true; s.appendChild(o); });
  const g = document.createElement('optgroup'); g.label = 'More'; const o = document.createElement('option'); o.value = 'e'; o.textContent = '<b>Elder</b>'; g.appendChild(o); s.appendChild(g);
  document.body.appendChild(s);
  window.__changes = []; s.addEventListener('change', () => window.__changes.push(s.value));
});

section('A press opens AMV’s list, not the system’s');
{
  await page.click('#t-sel');
  await page.waitForSelector('.amv-sel', { timeout: 5000 });
  const r = await page.evaluate(() => { const m = document.querySelector('.amv-sel'), s = document.getElementById('t-sel');
    return { role: m.getAttribute('role'), label: m.getAttribute('aria-label'), items: [...m.querySelectorAll('.amv-sel-t')].map(x => x.textContent),
      on: m.querySelector('.amv-sel-i.on .amv-sel-t')?.textContent, off: [...m.querySelectorAll('.amv-sel-i.off .amv-sel-t')].map(x => x.textContent),
      group: m.querySelector('.amv-sel-g')?.textContent, b: !!m.querySelector('b'), exp: s.getAttribute('aria-expanded'),
      under: m.getBoundingClientRect().top >= s.getBoundingClientRect().bottom - 1, wide: m.getBoundingClientRect().width >= s.getBoundingClientRect().width - 1 }; });
  ok(r.role === 'listbox' && r.label === 'Test choice' && r.exp === 'true', 'a listbox named after the select, which says it is open', r);
  ok(r.items.join() === 'Apple,Banana,Cherry,Date,<b>Elder</b>' && !r.b, 'every option, its text as text', r.items);
  ok(r.on === 'Apple' && r.off.join() === 'Banana' && r.group === 'More', 'the chosen one ticked, the disabled one dimmed, the group headed', r);
  ok(r.under && r.wide, 'under the select and at least as wide', r);
}

section('Choosing works by mouse and by keyboard, through the select’s own change');
{
  await page.click('.amv-sel-i >> text=Cherry');
  const a = await page.evaluate(() => ({ v: document.getElementById('t-sel').value, ch: window.__changes.slice(), open: !!document.querySelector('.amv-sel'), focus: document.activeElement.id }));
  ok(a.v === 'c' && a.ch.join() === 'c' && !a.open && a.focus === 't-sel', 'a click chooses, fires change once, closes, and leaves focus on the select', a);
  await page.click('#t-sel');
  await page.click('.amv-sel-i >> text=Banana');
  const b = await page.evaluate(() => ({ v: document.getElementById('t-sel').value, open: !!document.querySelector('.amv-sel') }));
  ok(b.v === 'c' && b.open, 'a disabled option cannot be chosen', b);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.querySelector('.amv-sel')), 'Escape closes it');
  await page.focus('#t-sel');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.amv-sel');
  await page.keyboard.press('ArrowUp');   // Banana is skipped
  await page.keyboard.press('Enter');
  const c = await page.evaluate(() => ({ v: document.getElementById('t-sel').value, ch: window.__changes.slice() }));
  ok(c.v === 'a' && c.ch.join() === 'c,a', 'Enter opens it; the arrows skip what cannot be chosen; Enter chooses', c);
  await page.click('#t-sel');
  await page.click('#t-sel');
  ok(await page.evaluate(() => !document.querySelector('.amv-sel')), 'a second press on the select closes it');
}

section('It is AMV’s look, in both themes');
{
  const r = await page.evaluate(async () => {
    const read = () => { const m = document.querySelector('.amv-sel'); const cs = getComputedStyle(m); return cs.backgroundColor; };
    document.getElementById('t-sel').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    await new Promise(x => setTimeout(x, 100)); const dark = read();
    document.body.classList.add('light'); await new Promise(x => setTimeout(x, 50)); const light = read();
    document.body.classList.remove('light');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return { dark, light, s1: getComputedStyle(document.body).getPropertyValue('--s1').trim() };
  });
  ok(r.dark !== r.light, 'its surface follows the theme', r);
}

ok(errors.length === 0, 'no page errors on a computer', errors.slice(0, 3));
await app.close();

section('A phone keeps the system picker');
{
  const ph = await bootApp({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ph.page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove();
    const s = document.createElement('select'); s.id = 't-sel'; s.style.cssText = 'position:fixed;left:40px;top:120px;z-index:9000';
    ['One', 'Two'].forEach(t => { const o = document.createElement('option'); o.textContent = t; s.appendChild(o); }); document.body.appendChild(s); });
  await ph.page.tap('#t-sel').catch(() => {});
  await ph.page.waitForTimeout(400);
  ok(await ph.page.evaluate(() => !document.querySelector('.amv-sel')), 'no AMV list on a touch screen - the phone’s own picker is the better control', null);
  ok(ph.errors.length === 0, 'no page errors on a phone', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('a-dropdown-opens-amvs-own-list') > 0) process.exitCode = 1;
done();

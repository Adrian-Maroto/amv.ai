/* MATCHES SHOW UNDER THE BOX AS YOU TYPE (Nov 17, the owner: "as you type,
   things start showing up like a little tab below - the way ChatGPT and
   Claude do it. Don't make it so you have to type the full thing").

   For Crew's jobs, Tasks and Integrations' apps:
     · part of a word is enough, and the list appears without pressing Enter;
     · it is a real combobox (role, expanded, the highlighted option);
     · arrows and Enter pick, Escape closes, a click picks;
     · picking does that screen's thing - opens the job, starts the task,
       puts the app's row on the page. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'O', email: 'o@x.com', ini: 'O' } });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
const list = () => page.evaluate(() => { const l = document.querySelector('.ta-list'); return l ? [...l.querySelectorAll('.ta-opt .ta-l')].map(x => x.textContent) : null; });
const combo = (sel) => page.evaluate((sel) => { const i = document.querySelector(sel); return { role: i.getAttribute('role'), exp: i.getAttribute('aria-expanded'), act: i.getAttribute('aria-activedescendant') }; }, sel);

section('Crew: part of a word, and the jobs are there');
{
  await page.evaluate(() => { saveStr('amv_plan', 'pro'); setTab('crew'); });
  await page.waitForSelector('#cx-q', { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.click('#cx-q');
  await page.keyboard.type('new', { delay: 30 });
  await page.waitForTimeout(250);
  const l = await list();
  ok(l && l.length > 0 && l.length <= 8, 'a short list appears under the box, without Enter', l);
  const subs = await page.evaluate(() => [...document.querySelectorAll('.ta-opt')].map(o => o.textContent));
  ok(subs.every(t => /(^|[^\p{L}])new/iu.test(t)), 'every match has a word starting with what was typed, in its name or the line under it', subs.slice(0, 3));
  const c = await combo('#cx-q');
  ok(c.role === 'combobox' && c.exp === 'true', 'and the box says so to a screen reader', c);
  await page.keyboard.press('ArrowDown');
  const c2 = await combo('#cx-q');
  ok(!!c2.act, 'the arrow highlights the first match', c2);
  const picked = await page.evaluate(() => new Promise(res => { const was = window.cwPeek; window.cwPeek = (id) => { window.cwPeek = was; res(id); }; setTimeout(() => res(null), 1500); document.getElementById('cx-q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }));
  ok(!!picked, 'and Enter opens that job', picked);
  ok(await page.evaluate(() => !document.querySelector('.ta-list')), 'the list goes away once one is picked');
}

section('Escape closes it');
{
  await page.click('#cx-q'); await page.fill('#cx-q', ''); await page.keyboard.type('pri', { delay: 30 }); await page.waitForTimeout(250);
  const before = await list();
  await page.keyboard.press('Escape');
  ok(before && before.length && await page.evaluate(() => !document.querySelector('.ta-list')), 'open, then closed by Escape', before && before.length);
}

section('Connections: "spot" narrows the list to Spotify as it is typed');
{
  /* Build 26 audit A013-A015: the box filters the offered connections in place,
     on every keystroke - part of a word is enough, no Enter. */
  await page.evaluate(() => setTab('integrations'));
  await page.waitForSelector('#int-q', { timeout: 15000 });
  await page.click('#int-q');
  await page.keyboard.type('spot');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ names: [...document.querySelectorAll('#int-catalog .int-name')].map(e => e.textContent.trim()), val: document.getElementById('int-q').value, focused: document.activeElement && document.activeElement.id }));
  ok(r.names[0] === 'Spotify' && r.names.length <= 3 && r.val === 'spot' && r.focused === 'int-q', 'Spotify first, a short list, and the box keeps what was typed and the focus', r);
}

section('Tasks: the matching tasks, and picking one starts it');
{
  await page.evaluate(() => setTab('tasks'));
  await page.waitForSelector('#tk-find', { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('.tk2-row').length > 5, null, { timeout: 15000 }).catch(() => {});
  const word = await page.evaluate(() => { const t = document.querySelector('.tk2-row .tk-t'); return t ? t.textContent.split(/\s+/).find(w => w.length >= 5) || '' : ''; });
  await page.click('#tk-find');
  await page.keyboard.type(word.slice(0, 3), { delay: 30 });
  await page.waitForTimeout(250);
  const l = await list();
  ok(word && l && l.length > 0, 'three letters of a task word bring matches', { word, l: l && l.slice(0, 3) });
  const picked = await page.evaluate(() => new Promise(res => { const was = window.launchTask; window.launchTask = (id) => { window.launchTask = was; res(id); }; setTimeout(() => res(null), 1500); document.querySelector('.ta-opt').click(); }));
  ok(!!picked, 'and a click starts that task', picked);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();

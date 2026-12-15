/* USAGE IS ONE MARK BESIDE THE BOX (queue item 30, owner Dec 15: "a very,
   very small button next to the chat - when you click on it you see how much
   usage you have, and when it resets").

   Checked with the server's usage numbers in place of the network: a ring
   beside the box in chat, Coding and Studio, drawn plain with no box,
   filled by the window nearest its limit; pressed, a panel lists each
   window the server counts with its share and when it resets, closes on
   Escape and a press elsewhere, and leads to the Usage screen. With no
   account there is no mark - nothing to read is shown as nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const H = 36e5;
const stub = () => {
  const now = Date.now();
  window.__usageCalls = 0;
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
  AMV_API.usage = async () => { window.__usageCalls++; return { plan: 'pro',
    window5h: { used: 42, limit: 50, resetAt: now + 2 * 36e5 }, day: { used: 30, limit: 100, resetAt: now + 9 * 36e5 },
    month: { used: 200, limit: 1000, resetAt: now + 12 * 864e5 } }; };
};
const marks = (page) => page.evaluate(() => [...document.querySelectorAll('.usage-mark')].filter(b => b.offsetParent).map(b => {
  const cs = getComputedStyle(b), arc = b.querySelector('.usage-arc');
  return { near: b.classList.contains('near'), bg: cs.backgroundColor, border: cs.borderTopWidth, dash: arc && arc.getAttribute('stroke-dasharray'), label: b.getAttribute('aria-label'), next: (b.nextElementSibling || {}).id || (b.nextElementSibling || {}).className };
}));

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(stub);
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); return _lazyLoad('usage-mark.js', () => !!window._usageMarkOn); });
await page.waitForFunction(() => document.querySelector('.usage-mark .usage-arc') && document.querySelector('.usage-mark').classList.contains('near'), null, { timeout: 8000 });

section('Chat: a ring beside the box, filled by the window nearest its limit');
{
  const m = await marks(page);
  ok(m.length === 1 && m[0].next === 'voice-btn', 'one ring, beside the microphone', m);
  ok((m[0].bg === 'rgba(0, 0, 0, 0)' || m[0].bg === 'transparent') && m[0].border === '0px', 'drawn plain, no box', m[0]);
  ok(/^42\.2\d /.test(m[0].dash) && m[0].near && /84%/.test(m[0].label), '84% of the five hours: the ring is 84% round, and says it is nearly full', m[0]);
}

section('Pressed: every window, how far along, and when it resets');
{
  await page.click('.usage-mark');
  await page.waitForSelector('.usage-pop-row', { timeout: 5000 });
  const p = await page.evaluate(() => { const pop = document.querySelector('.usage-pop'), r = pop.getBoundingClientRect(), b = document.querySelector('.usage-mark').getBoundingClientRect();
    return { rows: [...pop.querySelectorAll('.usage-pop-row')].map(x => x.querySelector('.usage-pop-top').textContent), plan: pop.querySelector('.usage-pop-plan').textContent,
      expanded: document.querySelector('.usage-mark').getAttribute('aria-expanded'), above: r.bottom <= b.top + 1, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0,
      meters: [...pop.querySelectorAll('[role="meter"]')].map(x => x.getAttribute('aria-valuenow')) }; });
  ok(p.rows.length === 3 && /^5-hour window/.test(p.rows[0]) && /^Today/.test(p.rows[1]) && /^This month/.test(p.rows[2]), 'the five hours, today and the month', p.rows);
  ok(p.meters.join() === '84,30,20', 'each with its share', p.meters);
  ok(/Starts over in 2 hours/.test(p.rows[0]) && /Starts over in 9 hours/.test(p.rows[1]) && /Resets \w{3}, \w{3} \d+/.test(p.rows[2]), 'and when each resets: a time from now, then a date', p.rows);
  ok(p.plan === 'Pro' && p.expanded === 'true' && p.above && p.inside, 'the plan named; open above the ring, on screen', p);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.querySelector('.usage-pop') && document.activeElement.classList.contains('usage-mark')), 'Escape closes it and returns to the ring');
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  await page.mouse.click(700, 200);
  ok(await page.evaluate(() => !document.querySelector('.usage-pop')), 'a press elsewhere closes it');
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  await page.click('.usage-pop-all');
  ok(await page.evaluate(() => S.tab) === 'usage', 'See all usage opens the Usage screen');
  await page.evaluate(() => setTab('chat'));
}

section('Coding and Studio have it too, beside Send');
{
  await page.evaluate(async () => { window._wsNew('script'); for (let k = 0; k < 100 && !document.getElementById('dev-send'); k++) await new Promise(x => setTimeout(x, 50)); });
  await page.waitForTimeout(400);
  const c = await marks(page);
  ok(c.some(x => x.next === 'dev-send' && /84%/.test(x.label)), 'Coding: beside Send', c);
  await page.evaluate(async () => { window._wsNew('studio'); await new Promise(x => setTimeout(x, 800)); });
  const s0 = await marks(page);
  ok(s0.some(x => /dsn-go/.test(x.next) && /84%/.test(x.label)), 'Studio, a new design: beside Send', s0);
  await page.evaluate(async () => { const a = _studioNewArtifact('Poster', 'page', 'a poster'); a.html = '<h1>x</h1>'; a.history = [{ brief: 'a poster', html: a.html, ts: Date.now() }]; _STUDIO.atHome = false; renderDesignView(); });
  await page.waitForSelector('.st-send', { timeout: 8000 });
  await page.waitForTimeout(300);
  const s = await marks(page);
  ok(s.some(x => /st-send|studio-refine-go/.test(x.next) && /84%/.test(x.label)), 'Studio, in a design: beside Send', s);
  await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/usage-mark-studio.png' });
}

section('Light mode, and Spanish');
{
  await page.evaluate(async () => { setTab('chat'); _themeApply('light'); saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); _applyDir(); });
  await page.waitForTimeout(400);
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  const t = await page.evaluate(() => ({ h: document.querySelector('.usage-pop-h span').textContent, all: document.querySelector('.usage-pop-all').textContent, row: document.querySelector('.usage-pop-top span').textContent, reset: document.querySelector('.usage-pop-reset').textContent }));
  ok(t.h === 'Uso del plan' && t.all === 'Ver todo el uso' && t.row === 'Ventana de 5 horas', 'in Spanish', t);
  ok(t.reset === 'Vuelve a empezar dentro de 2 horas', 'when it resets too, in Spanish', t.reset);
  await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/usage-mark-light-es.png' });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { _themeApply('dark'); saveStr('amv_lang', 'en'); _applyDir(); });
}

section('With no account, no mark');
{
  await page.evaluate(() => { try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => false }); } catch (e) {} renderChatMsgs(); document.body.appendChild(document.createElement('i')); });
  await page.waitForTimeout(300);
  ok((await marks(page)).length === 0, 'nothing to read is shown as nothing');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('usage-is-one-mark-beside-the-box') > 0) process.exitCode = 1;
done();

/* THINGS OPEN AT ONCE (owner, Dec 15, queue 38 and 46: "when I open a code,
   a new one, share, the three lines, the usage - it shouldn't take so many
   seconds; half a second, with a loader like the leading assistants, and
   only where something really waits").

   What waited on the network now opens first and fills in behind: Share
   opens its window at once and makes the link inside it; the usage panel
   shows what is known at once and refreshes behind it. A screen whose code
   has to be fetched shows nothing for a third of a second and a spinner only
   if the wait goes past that. Coding's code panel is fetched when Coding
   opens, not when Code is pressed. The menu slides in about a tenth of a
   second. Measured with a slow server (3 s) and the CPU slowed four times;
   the budgets are tripwires, not targets. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1440, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
  const c = newConvObj('Garden plan'); c.msgs = [{ r: 'u', c: 'hi' }, { r: 'a', c: 'Hello.' }]; S.convs = [c]; S.cur = c.id; renderHist(); renderChatMsgs(); });
await page.waitForTimeout(1500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

section('Share opens its window at once, even when the server takes 3 seconds');
{
  const r = await page.evaluate(async () => {
    window._createHostedShare = () => new Promise(res => setTimeout(() => res({ url: 'https://amv.example/s/abc', id: 'abc' }), 3000));
    const t = performance.now(); shareConv(S.cur);
    const o = document.getElementById('ovr'); const at = Math.round(performance.now() - t);
    const first = { at, open: o.classList.contains('on'), text: o.textContent.replace(/\s+/g, ' ').trim() };
    await new Promise(x => setTimeout(x, 3600));
    return { first, later: document.getElementById('share-link') ? document.getElementById('share-link').value : null };
  });
  ok(r.first.open && r.first.at < 150, 'the window is open within a moment', r.first);
  ok(/Share this conversation/.test(r.first.text) && /Making the link/.test(r.first.text), 'it says it is making the link', r.first.text);
  ok(r.later === 'https://amv.example/s/abc', 'and the link arrives in the same window', r.later);
  await page.evaluate(() => closeOvr());
  const closed = await page.evaluate(async () => { shareConv(S.cur); closeOvr(); await new Promise(x => setTimeout(x, 3600)); return document.getElementById('ovr').classList.contains('on'); });
  ok(!closed, 'closed while the link was being made, it stays closed');
}

section('The usage panel shows what is known at once');
{
  await page.evaluate(() => { _lazyLoad('usage-mark.js', () => !!window._usageMarkOn); });
  await page.waitForFunction(() => !!window._usageMarkOn, null, { timeout: 30000 });
  const r = await page.evaluate(async () => {
    try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {} try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
    _srvUsage = { plan: 'pro', window5h: { used: 42, limit: 100, resetAt: Date.now() + 2 * 36e5 }, day: { used: 3, limit: 10, resetAt: Date.now() + 9 * 36e5 }, month: { used: 2, limit: 10, resetAt: Date.now() + 9 * 864e5 } };
    window._srvUsageRefresh = () => new Promise(res => setTimeout(() => res(_srvUsage), 3000));
    renderChatMsgs(); await new Promise(x => setTimeout(x, 600));
    const b = document.querySelector('.usage-mark'); if (!b) return { mark: false };
    const t = performance.now(); b.click();
    const pop = document.querySelector('.usage-pop'); const at = Math.round(performance.now() - t);
    return { mark: true, at, rows: pop ? pop.querySelectorAll('.usage-pop-row').length : 0, waiting: pop ? /Checking/.test(pop.textContent) : null };
  });
  ok(r.mark, 'the mark is there');
  ok(r.at < 150 && r.rows === 3 && r.waiting === false, 'pressed, it shows the three windows at once - no "Checking..." while the server answers', r);
  await page.keyboard.press('Escape');
}

section('A screen fetched on first use: nothing for a third of a second, then a spinner');
{
  const r = await page.evaluate(async () => {
    /* The shared waiting place every screen fetched on first use goes
       through (_lazyScreen), driven with a file nothing has fetched yet. */
    /* A file that takes 1.5 s and then fails, put in place of the fetch. */
    window.__realLazy = _lazyLoad; window._lazyLoad = () => new Promise(r => setTimeout(() => r(false), 1500));
    window.__lzProbe = function(){}; _lazyScreen('legal.js', window.__lzProbe, '__lzProbe');
    const ph = document.querySelector('#vc .lz-wait, #vc [data-lazy]');
    const op = (e) => e ? Number(getComputedStyle(e).opacity) : -1;
    const early = op(ph);
    await new Promise(x => setTimeout(x, 700));
    const ph2 = document.querySelector('#vc .lz-wait, #vc [data-lazy]');
    return { found: !!ph, early, later: op(ph2), spin: !!(ph2 && ph2.querySelector('.spin')) };
  });
  ok(r.found, 'the screen shows its waiting place', r);
  ok(r.early === 0 || r.early === -1 || r.early < 0.2, 'nothing shows in the first moment, so a quick arrival flashes nothing', r);
  ok(r.later > 0.9 && r.spin, 'past a third of a second, a spinner', r);
  const fail = await page.evaluate(async () => { await new Promise(x => setTimeout(x, 2500)); const e = document.querySelector('#vc [data-lazy]'); return e ? { text: e.textContent, op: Number(getComputedStyle(e).opacity) } : null; });
  ok(fail && /could not be loaded/.test(fail.text) && fail.op === 1, 'and if the file never comes, the "Try again" is plainly on screen', fail);
  await page.evaluate(() => { window._lazyLoad = window.__realLazy; });
}

section('Coding fetches its code panel when it opens, not when Code is pressed');
{
  await page.evaluate(() => _wsLibrary('script'));
  await page.waitForSelector('.ws-lib', { timeout: 45000 });
  const ready = await page.waitForFunction(() => typeof window._devDeploy === 'function' && !!window._codeEditor, null, { timeout: 30000 }).then(() => true, () => false);
  ok(ready, 'the code panel and its colours are already here');
}

section('The menu (the three lines) slides in about a tenth of a second');
{
  await page.evaluate(() => setTab('chat'));
  await page.waitForTimeout(500);
  const ms = await page.evaluate(async () => { const sb = document.getElementById('sb'); const t = performance.now(); document.getElementById('tsb').click(); let last = '', stable = 0; while (performance.now() - t < 3000) { await new Promise(r => requestAnimationFrame(r)); const k = sb.getBoundingClientRect().width + ''; if (k === last) { if (++stable > 3) break; } else { stable = 0; last = k; } } return Math.round(performance.now() - t); });
  ok(ms < 450, 'it has settled well within half a second, even slowed four times', ms);
  await page.evaluate(() => document.getElementById('tsb').click());
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('things-open-at-once') > 0) process.exitCode = 1;
done();

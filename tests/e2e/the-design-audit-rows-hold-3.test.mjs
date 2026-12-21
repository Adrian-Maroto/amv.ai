/* THE DESIGN AUDIT'S ROWS HOLD, PART THREE (Build 26 audit, Dec 21 onward).
   Same rule as the first two: each section asserts what its row says, and each
   was seen to fail with the fix taken out. Its own file so it stays quick. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, tab: 'chat', user: { name: 'Ana', email: 'ana@example.com', ini: 'A' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A215: while Google’s picker is open AMV has a way to it and a way out, and the window itself never waits for ever');
{
  const ctx = page.context();
  await ctx.route(/apis\.google\.com|accounts\.google\.com/, r => r.abort());
  await page.evaluate(() => {
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    AMV_API._fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, configured: true, clientId: 'cid', apiKey: 'k', appId: '123456789012' }) });
  });
  const popP = ctx.waitForEvent('page');
  const res = page.evaluate(() => _gPickFile().then(r => ({ r }), e => ({ e: e.message })));
  await page.waitForSelector('#modal-ok'); await page.click('#modal-ok');
  const pop = await popP; await pop.waitForSelector('button', { timeout: 15000 });
  const w = await pop.evaluate(() => ({ say: document.getElementById('say').textContent, role: document.getElementById('say').getAttribute('role'), b: [...document.querySelectorAll('button')].map(x => x.textContent) }));
  ok(/could not load/.test(w.say) && w.role === 'status' && w.b.join() === 'Try again,Close', 'the window says Google did not load, with Try again and Close', w);
  await Promise.all([pop.waitForEvent('load'), pop.click('button')]); await pop.waitForSelector('button', { timeout: 15000 });
  await page.waitForFunction(() => /Google’s window/.test(document.getElementById('ovr').textContent));
  const mine = await page.evaluate(() => ({ t: document.getElementById('ovr').textContent, ok: document.getElementById('modal-ok').textContent }));
  ok(/Nothing is shared with AMV until you pick/.test(mine.t) && mine.ok === 'Show the window', 'trying again does not end the choice, and AMV still says where to look', mine);
  await page.click('#modal-cancel'); const r = await res; await page.waitForTimeout(300);
  ok(r.e === 'No file was chosen.' && pop.isClosed(), 'and Cancel in AMV closes Google’s window too', r);
}

section('A215: a shared page that is slow offers another try, and a cut link says what happened');
{
  const link = 'art=' + Buffer.from(JSON.stringify({ k: 'art', t: 'My page', h: true, c: '<p>Hi</p>' })).toString('base64');
  const share = await bootApp({ tab: 'chat' }); const p = share.page;
  const slow = await p.evaluate(async (link) => {
    _SHARED_SLOW = 50; const real = window._previewSend; _previewSend = () => {};
    location.hash = link; const out = { shown: _checkSharedArtifact(), first: document.querySelector('.shared-wait').textContent };
    await new Promise(x => setTimeout(x, 200)); out.slow = document.querySelector('.shared-wait').textContent;
    _previewSend = real; _SHARED_SLOW = 8000; document.querySelector('.shared-wait button').click();
    for (let i = 0; i < 80 && document.querySelector('.shared-wait'); i++) await new Promise(x => setTimeout(x, 100));
    out.after = !!document.querySelector('.shared-wait'); out.named = document.querySelector('.shared-art-frame').title; return out;
  }, link);
  ok(/^Loading/.test(slow.first) && /longer than it should\. Try again$/.test(slow.slow), 'it says it is loading, then that it is slow, with Try again', slow);
  ok(slow.after === false && slow.named === 'My page', 'and the wait goes when the page is there', slow);
  const cut = await p.evaluate((link) => { location.hash = link.slice(0, 40); const a = _checkSharedArtifact(), t = document.body.textContent; location.hash = 'share=xx%%'; const b = _checkSharedView(); return { a, b, t, t2: document.body.textContent }; }, link);
  ok(cut.a && cut.b && /This shared link is incomplete/.test(cut.t) && /This shared link is incomplete/.test(cut.t2), 'a link cut short says so instead of showing AMV’s front page', cut);
  await share.close();
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold-3') > 0) process.exitCode = 1;
done();

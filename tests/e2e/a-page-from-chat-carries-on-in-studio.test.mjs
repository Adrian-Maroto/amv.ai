/* A PAGE FROM CHAT CARRIES ON IN STUDIO (Dec 12; research register F080:
   "a chat can open a design"). The panel that shows an HTML answer offers
   "Open in Studio": the page becomes version 1 of a new design, the design's
   first line names the chat it came from, and Studio opens on it - with its
   checks running like on any design. Code that is not a page is not offered
   it, and a design being made is not interrupted. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const PAGE = '<!doctype html><html lang="en"><body><h1>Brew &amp; Co.</h1><p>Fresh daily.</p></body></html>';
const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' }, viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate((html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  S.convs = [{ id: 'c-cafe', title: 'Café landing page', msgs: [], updated: Date.now() }, ...S.convs]; S.cur = 'c-cafe';
  window.__page = _artifactStore(html, 'html', true);
  window.__code = _artifactStore('print("hi")', 'python', false);
}, PAGE);

section('Only a page is offered to Studio');
{
  await page.evaluate(() => openArtifact(window.__code.id));
  await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => !!document.getElementById('art-studio'))), 'not for code that is not a page');
  await page.evaluate(() => openArtifact(window.__page.id));
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !!document.getElementById('art-studio')), 'offered for a page');
}

section('It becomes version 1 of a new design, saying which chat it came from');
{
  await page.click('#art-studio');
  for (let i = 0; i < 60; i++) { if (await page.evaluate(() => S.tab === 'studio' && !!document.querySelector('#st-log .st-said'))) break; await page.waitForTimeout(100); }
  const s = await page.evaluate(() => {
    const a = _studioActive();
    return { tab: S.tab, n: a && a.history.length, html: a && a.html, from: a && a.fromChat, brief: a && a.history[0].brief,
      ask: (document.querySelector('#st-log .st-u') || {}).textContent, panel: !!document.querySelector('#art-panel.on') };
  });
  ok(s.tab === 'studio' && s.n === 1 && /Brew &amp; Co\./.test(s.html), 'Studio opens with the page as version 1', s);
  ok(s.from && s.from.conv === 'c-cafe' && s.brief === 'From the chat “Café landing page”' && s.ask === 'From the chat “Café landing page”', 'and its first line names the chat', s);
  ok(!s.panel, 'the chat’s panel is closed behind it');
  await page.frameLocator('#studio-frame').locator('h1').waitFor({ timeout: 8000 });
  ok((await page.frameLocator('#studio-frame').locator('h1').textContent()) === 'Brew & Co.', 'the preview shows the page');
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => { const n = document.querySelector('#st-log .st-notes'); return !!(n && n.dataset.checked); })) break; await page.waitForTimeout(100); }
  ok(await page.evaluate(() => { const n = document.querySelector('#st-log .st-notes'); return !!(n && n.dataset.checked); }), 'and Studio’s checks run on it like any design');
}

section('A design being made is not interrupted');
{
  const r = await page.evaluate(async () => {
    setTab('chat'); await new Promise(x => setTimeout(x, 200));
    const before = _studioActive() && _studioActive().id;
    _STUDIO.generating = true;
    openArtifact(window.__page.id); await new Promise(x => setTimeout(x, 200));
    document.getElementById('art-studio').click(); await new Promise(x => setTimeout(x, 200));
    const after = _studioActive() && _studioActive().id;
    _STUDIO.generating = false;
    return { same: before === after, tab: S.tab, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ') };
  });
  ok(r.same && r.tab === 'chat' && /still being made/.test(r.toast), 'it says so and changes nothing', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-page-from-chat-carries-on-in-studio') > 0) process.exitCode = 1;
done();

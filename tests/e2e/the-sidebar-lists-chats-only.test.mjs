/* AMV'S SIDEBAR LISTS CHATS ONLY (owner, Dec 10: "AMV main screen past chats
   should be just the text ones").

   Until Dec 10 the sidebar listed chats, a hairline, then "Recent builds"
   (owner, Oct 31). Build is now two places of their own, Script and Studio,
   and each lists its own sessions in its own left bar - so the main list is
   chats, newest first, and nothing else, even when the newest thing of all is
   a build. The builds are not lost: they are listed where they were made. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

const read = () => page.evaluate(() => {
  const area = document.getElementById('hist');
  /* The period headings over the chats (Today, Yesterday... since Dec 8) are
     not part of what this measures. */
  const seq = [...area.children].filter(el => !el.classList.contains('hist-day')).map(el =>
    el.classList.contains('hi') ? 'row:' + (el.querySelector('.hit') || {}).textContent : el.className);
  const h = document.getElementById('hist-header');
  return { seq, text: area.textContent, header: h ? h.textContent.trim() : '', headerShown: !!h && !h.classList.contains('hh-off') };
});

section('Chats, newest first - and no build, even the newest thing of all');
{
  await page.evaluate(() => {
    const now = Date.now();
    S.convs = [
      { id: 'c1', title: 'Trip to Lisbon', msgs: [{ r: 'user', c: 'hi' }], _t: now - 5000 },
      { id: 'c2', title: 'Tax questions', msgs: [{ r: 'user', c: 'hi' }], _t: now - 1000 },
    ];
    _SESSIONS.length = 0;
    _SESSIONS.push({ id: 's1', kind: 'dev', title: 'Landing page', updated: now, state: {} });
    _SESSIONS.push({ id: 's2', kind: 'lab', title: 'Data script', updated: now - 9000, state: {} });
    _SESSIONS.push({ id: 's3', kind: 'studio', title: 'Poster', updated: now - 100, state: {} });
    renderHist();
  });
  const r = await read();
  ok(r.headerShown && /Recent chats/.test(r.header), 'the heading says "Recent chats"', r.header);
  ok(JSON.stringify(r.seq) === JSON.stringify(['row:Tax questions', 'row:Trip to Lisbon']), 'the two chats, newest first, and nothing else', r.seq);
  ok(!/Landing page|Data script|Poster|Recent builds/.test(r.text), 'no build and no "Recent builds" heading', r.text.slice(0, 200));
}

section('Only builds: the sidebar is empty, and the builds are in Script and Studio');
{
  await page.evaluate(() => { S.convs = []; renderHist(); });
  const r = await read();
  ok(!r.headerShown && r.seq.length === 0, 'no heading and no rows', r);
  await page.evaluate(() => _wsLibrary('script'));
  await page.waitForSelector('#ws-side .ws-rec-i', { timeout: 10000 });
  ok((await page.evaluate(() => [...document.querySelectorAll('#ws-side .ws-rec-i')].map(b => b.textContent).join())) === 'Landing page,Data script', 'Script lists its two', 0);
  await page.evaluate(() => _wsLibrary('studio'));
  await page.waitForFunction(() => document.querySelector('#ws-side .ws-rec-i')?.textContent === 'Poster', null, { timeout: 10000 });
  ok(true, 'and Studio its one');
  await page.evaluate(() => setTab('chat'));
}

section('On a phone too');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    S.convs = [{ id: 'c1', title: 'Trip to Lisbon', msgs: [{ r: 'user', c: 'hi' }], _t: Date.now() }];
    renderHist();
  });
  const r = await read();
  ok(JSON.stringify(r.seq) === JSON.stringify(['row:Trip to Lisbon']), 'the chat alone', r.seq);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-sidebar-lists-chats-only') > 0) process.exitCode = 1;
done();

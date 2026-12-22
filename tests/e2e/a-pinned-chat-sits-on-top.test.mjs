/* A PINNED CHAT SITS ON TOP (owner, Dec 15, queue 45: "for chat it
   shouldn't be star, it should be pinned ... and when you pin it it should
   show above all the other ones. Add this to Coding and Studio too").

   The chat menu says Pin / Unpin with a pin; a pinned chat goes to the top of
   Recents under "Pinned", above Today and the rest, whatever its date; the
   star filter is gone (pinned chats are already on top). Kept in the chat's
   own `starred` field, so nothing saved changes shape. Coding's and Studio's
   recents pin the same way, from each session's menu.

   It replaces starred-chats-can-actually-be-shown, whose filter button the
   owner's change removed; that suite's last section - the Recents heading
   hidden by a class, not an inline style - is kept below. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;

const seed = () => page.evaluate(() => {
  const now = Date.now();
  S.convs = [
    { id: 'a', title: 'Fresh one', starred: false, msgs: [{ r: 'u', c: 'hi' }], updated: now },
    { id: 'b', title: 'Old one',   starred: false, msgs: [{ r: 'u', c: 'yo' }], updated: now - 40 * 864e5 },
  ];
  S.cur = 'a'; S.starFilter = false;
  if (Array.isArray(_SESSIONS)) _SESSIONS.length = 0;
  renderHist();
});
const list = () => page.evaluate(() => [...document.querySelectorAll('#hist > *')].map(e => e.querySelector('.hit') && e.querySelector('.hit').textContent + (e.querySelector('.rec-pin[aria-label="Pinned"]') ? ' (pin)' : '')).filter(Boolean));
const menuOf = async (id) => { await page.hover('#hist .hi[data-id="' + id + '"]'); await page.click('#hist .hi[data-id="' + id + '"] .hidots'); await page.waitForSelector('.ctxm'); };

section('The menu says Pin, and pinning puts the chat on top');
{
  await seed();
  ok(await page.evaluate(() => !document.getElementById('star-filter')), 'there is no star filter any more');
  let l = await list();
  ok(l[l.length - 1] === 'Old one', 'an old chat starts at the bottom', l);
  await menuOf('b');
  const label = await page.evaluate(() => document.getElementById('cm-star').textContent.trim());
  ok(label === 'Pin', 'its menu says Pin', label);
  ok(await page.evaluate(() => !/polygon/.test(document.getElementById('cm-star').innerHTML)), 'with a pin, not a star');
  await page.click('#cm-star'); await page.waitForTimeout(200);
  l = await list();
  ok(l.join('|') === 'Old one (pin)|Fresh one', 'it moves to the top of the same list, with a pin that says so', l);
  ok(await page.evaluate(() => S.convs.find(c => c.id === 'b').starred === true), 'kept in the chat\'s own field, so nothing saved changes shape');
  await menuOf('b');
  ok(await page.evaluate(() => document.getElementById('cm-star').textContent.trim()) === 'Unpin', 'its menu then says Unpin');
  await page.click('#cm-star'); await page.waitForTimeout(200);
  l = await list();
  ok(l.join('|') === 'Fresh one|Old one', 'unpinned, it goes back to its place by date', l);
}

section('In Spanish');
{
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); });
  await seed();
  await page.evaluate(() => { S.convs[1].starred = true; renderHist(); });
  await page.waitForTimeout(300);
  const pin = await page.evaluate(() => document.querySelector('#hist .hi .rec-pin').getAttribute('aria-label'));
  ok(pin === 'Fijados', 'the pin is read out as "Fijados"', pin);
  await menuOf('b');
  ok(await page.evaluate(() => document.getElementById('cm-star').textContent.trim()) === 'Dejar de fijar', 'and the menu "Dejar de fijar"');
  await page.keyboard.press('Escape');
  await page.evaluate(async () => { saveStr('amv_lang', 'en'); await _i18nLoadPack('en'); });
}

section('Coding\'s recents pin the same way');
{
  await page.evaluate(() => {
    const now = Date.now();
    _SESSIONS.length = 0;
    _SESSIONS.push({ id: 's-new', kind: 'dev', title: 'New site', updated: now, state: { project: { 'a.html': '<p>a</p>' }, log: [] } });
    _SESSIONS.push({ id: 's-old', kind: 'dev', title: 'Old site', updated: now - 9e8, state: { project: { 'b.html': '<p>b</p>' }, log: [] } });
    _wsLibrary('script');
  });
  await page.waitForSelector('#ws-side .ws-rec-row', { timeout: 45000 });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#ws-side .rec-h, #ws-side .ws-rec-row')].map(e => e.classList.contains('rec-h') ? '#' + e.textContent : e.querySelector('.ws-rec-i').textContent + (e.querySelector('.rec-pin[aria-label="Pinned"]') ? ' (pin)' : '')));
  let r = await rows();
  ok(r.join('|') === '#Recents|New site|Old site', 'newest first to begin with', r);
  await page.evaluate(() => [...document.querySelectorAll('#ws-side .ws-rec-row')].find(x => /Old site/.test(x.textContent)).querySelector('.ws-rec-m').click());
  await page.waitForTimeout(200);
  await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], .ws-menu button, .ctxm button')].find(b => b.textContent.trim() === 'Pin').click());
  await page.waitForTimeout(300);
  r = await rows();
  ok(r.join('|') === '#Recents|Old site (pin)|New site', 'pinned, it sits on top of the same list, with a pin', r);
  ok(await page.evaluate(() => _SESSIONS.find(s => s.id === 's-old').pinned === true), 'and it stays pinned in the saved session');
  await page.evaluate(() => setTab('chat'));
}

section('The Recents heading can be hidden, which needed a class rather than a style');
{
  const hidden = await page.evaluate(() => {
    S.convs = []; S.starFilter = false;
    if (Array.isArray(_SESSIONS)) _SESSIONS.length = 0;
    renderHist();
    /* Invisible, not removed: it keeps its height so that showing it once the
       saved chats are read does not push the list down (LAYER A320). */
    const cs = getComputedStyle(document.getElementById('hist-header'));
    return cs.display === 'none' ? 'none' : cs.visibility;
  });
  ok(hidden === 'none' || hidden === 'hidden', 'with nothing to list, the heading goes away', hidden);
  const shown = await page.evaluate(() => {
    S.convs = [{ id: 'a', title: 'One', starred: false, msgs: [{ r: 'u', c: 'hi' }], updated: 1 }];
    S.cur = 'a'; renderHist();
    return getComputedStyle(document.getElementById('hist-header')).display;
  });
  ok(shown === 'flex', 'and comes back when there is', shown);
  /* The bug was that an inline style lost to !important. If the call sites
     ever go back to setting style.display, this catches it: setting the
     inline property must NOT be what decides whether the heading shows. */
  const inlineLoses = await page.evaluate(() => {
    const h = document.getElementById('hist-header');
    h.style.display = 'none';
    const got = getComputedStyle(h).display;
    h.style.display = '';
    return got;
  });
  ok(inlineLoses !== 'none',
     'and an inline display is still outranked, so the class is doing the work', inlineLoses);
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
if (report('a-pinned-chat-sits-on-top') > 0) process.exitCode = 1;
done();

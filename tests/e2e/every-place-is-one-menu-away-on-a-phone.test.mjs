/* EVERY PLACE IS ONE TAP OR ONE MENU AWAY ON A PHONE (owner, Nov 24: "the bar
   at the bottom and the list on the side ... some sections you can't even get
   to"; Nov 25: a bar of four - Chat, Build, Crew, Tasks - with the menu for the
   rest, the shape the two most used assistants moved to that week).

   Held, at 390x844, by what receives the tap (elementFromPoint), not by where
   boxes are:
     · the bar holds exactly Chat, Build, Crew, Tasks, labelled, each taking
       the tap and going there, the current one marked;
     · the menu does not list those four again (New chat stays: it starts one);
     · every other place in the menu is on screen, labelled, takes the tap, and
       goes there;
     · the bar stays put while somebody types (nothing jumps under a tap);
     · New chat is in the top bar, and Settings is behind the avatar. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 390, height: 844 }, user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => { try { localStorage.setItem('amv_consent', JSON.stringify({ v: 1, analytics: false, at: Date.now() })); } catch (e) {} });
await page.waitForTimeout(500);
await page.evaluate(() => { document.querySelectorAll('.cc-banner').forEach(b => b.remove()); });

section('The bar of four');
const BAR = [['chat', 'Chat'], ['build', 'Build'], ['crew', 'Crew'], ['tasks', 'Tasks']];
const bar = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav [data-bntab]')].map(b => [b.dataset.bntab, b.innerText.trim()]));
ok(JSON.stringify(bar) === JSON.stringify(BAR), 'Chat, Build, Crew, Tasks - in that order, labelled', bar);
for (const [tab, label] of BAR) {
  await page.evaluate(() => { setTab('help'); });
  const r = await page.evaluate((tab) => {
    const el = document.querySelector('#bottom-nav [data-bntab="' + tab + '"]'); const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
    return { onScreen: b.top >= 0 && b.bottom <= innerHeight + 1, takes: !!(hit && (hit === el || el.contains(hit))), h: Math.round(b.height), w: Math.round(b.width) };
  }, tab);
  ok(r.onScreen && r.takes && r.h >= 44 && r.w >= 44, label + ': on screen, big enough, takes the tap', r);
  await page.click('#bottom-nav [data-bntab="' + tab + '"]');
  await page.waitForTimeout(300);
  /* Dec 10: Build is Script and Studio, so on a phone it opens a small menu of
     the two, on screen above the bar; choosing one goes there, and Build stays
     the marked place. */
  let dest = tab;
  if (tab === 'build') {
    const m = await page.evaluate(() => { const m = document.getElementById('bn-build'); if (!m) return null; const r = m.getBoundingClientRect();
      return { items: [...m.querySelectorAll('[role="menuitem"]')].map(b => b.textContent.trim()), onScreen: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, focus: m.contains(document.activeElement) }; });
    ok(m && m.items.join() === 'Coding,Studio' && m.onScreen && m.focus, '... Build opens Coding and Studio, on screen, focus in the menu', m);
    await page.click('#bn-build [role="menuitem"] >> text=Coding');
    await page.waitForTimeout(400);
    dest = 'script';
  }
  const now = await page.evaluate((tab) => ({ tab: S.tab, marked: document.querySelector('#bottom-nav [data-bntab="' + tab + '"]').getAttribute('aria-current') }), tab);
  ok(now.tab === dest && now.marked === 'page', '... goes to ' + (dest === tab ? label : 'Coding') + ' and marks ' + label, now);
}
const shown = await page.evaluate(() => { const r = document.getElementById('bottom-nav').getBoundingClientRect(); return { bottom: Math.round(innerHeight - r.bottom), h: Math.round(r.height) }; });
ok(shown.bottom <= 1 && shown.h >= 56, 'the bar sits on the bottom edge', shown);

section('The menu does not repeat the four');
await page.evaluate(() => { if (!S.sbOpen) toggleSb(); });
await page.waitForTimeout(350);
const dup = await page.evaluate(() => ['build', 'crew', 'tasks'].filter(t => [...document.querySelectorAll('#sb [data-tab="' + t + '"]')].some(e => e.getBoundingClientRect().width > 0)));
ok(dup.length === 0, 'Build, Crew and Tasks are not listed again in the menu', dup);
await page.evaluate(() => { if (S.sbOpen) toggleSb(); });

section('The bar stays put while somebody types');
/* Hiding it on focus moved the layout between a tap and its click, so a tap
   on "+" missed (gate, Nov 25). The keyboard covers the bottom anyway. */
await page.evaluate(() => setTab('chat'));
await page.waitForTimeout(300);
const y0 = await page.evaluate(() => document.getElementById('att-btn').getBoundingClientRect().top);
await page.focus('#mta');
await page.waitForTimeout(150);
const y1 = await page.evaluate(() => document.getElementById('att-btn').getBoundingClientRect().top);
ok(Math.abs(y1 - y0) < 1, 'focusing the box moves nothing', { y0, y1 });
await page.evaluate(() => document.activeElement.blur());

const PLACES = [['chat', 'New chat'], ['handoff', 'Handoff']];

section('Every other place in the menu is on screen, labelled, and takes the tap');
for (const [tab, label] of PLACES) {
  await page.evaluate(() => { if (S.sbOpen) toggleSb(); setTab('settings'); setTab('help'); });
  await page.click('#tsb');
  await page.waitForTimeout(350);
  const r = await page.evaluate(({ tab, label }) => {
    const el = [...document.querySelectorAll('#sb [data-tab="' + tab + '"]')].find(e => e.getBoundingClientRect().width > 0);
    if (!el) return { found: false };
    const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
    return { found: true, onScreen: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth,
      labelled: (el.innerText || '').trim() === label, takes: !!(hit && (hit === el || el.contains(hit))), h: Math.round(b.height) };
  }, { tab, label });
  ok(r.found && r.onScreen && r.labelled && r.takes && r.h >= 40, label + ': on screen, labelled, takes the tap', r);
  await page.click('#sb [data-tab="' + tab + '"]:visible');
  await page.waitForTimeout(350);
  const now = await page.evaluate(() => ({ tab: S.tab, open: !!S.sbOpen }));
  ok(now.tab === tab && !now.open, '... and goes to ' + label + ', closing the menu', now);
}

/* Integrations, Memory and Spending moved from a row of bare icons under the
   sidebar into the account menu, by name (owner, Dec 15, suggestion 31): one
   press on the avatar away, on a phone as anywhere. */
section('Integrations, Memory and Spending are in the account menu, by name');
for (const [tab, label] of [['integrations', 'Integrations'], ['memory', 'Memory'], ['spend', 'Spending']]) {
  await page.evaluate(() => { if (S.sbOpen) toggleSb(); setTab('help'); });
  await page.click('#nav-av');
  await page.waitForTimeout(250);
  const r = await page.evaluate((tab) => {
    const el = document.querySelector('.prof-item[data-ptab="' + tab + '"]');
    if (!el) return { found: false };
    const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
    return { found: true, onScreen: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth,
      label: (el.innerText || '').trim(), takes: !!(hit && (hit === el || el.contains(hit))), h: Math.round(b.height) };
  }, tab);
  ok(r.found && r.onScreen && r.label === label && r.takes && r.h >= 40, label + ': on screen, labelled, takes the tap', r);
  await page.click('.prof-item[data-ptab="' + tab + '"]');
  await page.waitForTimeout(350);
  const now = await page.evaluate(() => ({ tab: S.tab, menu: !!document.querySelector('.prof-item[data-ptab]') }));
  ok(now.tab === tab && !now.menu, '... and goes to ' + label + ', closing the menu', now);
}

section('New chat in the top bar, Settings behind the avatar');
await page.evaluate(() => setTab('crew'));
await page.click('#nav-new');
await page.waitForTimeout(250);
ok(await page.evaluate(() => S.tab === 'chat'), 'New chat opens chat');
await page.click('#nav-av');
await page.waitForTimeout(250);
ok(await page.evaluate(() => [...document.querySelectorAll('button,[role=menuitem],a')].some(e => /^Settings$/.test((e.innerText || '').trim()) && e.getBoundingClientRect().width > 0)),
   'the avatar opens a menu with Settings');

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors);

report();
await app.close();
done();

/* THE PROFILE IN CODING AND STUDIO STAYS THERE (owner, Dec 25: "when I go to coding or studio and I open
   the profile ... it shows the main chat screen for a second, and then when I click out of it, it goes back
   ... It doesn't show anything else ... it shouldn't show all the options, right? just like settings, etc.,
   things that are coding or studio related").

   Settings is a window over the screen somebody is on; behind it the frame turned into the main AMV's, and
   back on closing, when the whole of the work was drawn again. Now:
   - the menu there holds the account's few things and that place's own, and nothing of the other one;
   - Settings and Help keep the frame they were opened from, from the first frame drawn, and over a refresh;
   - closing Settings takes the window away: the preview is the same one, where it was;
   - what was changed in Settings is there on closing; in the main AMV the menu is the whole one.
   With the real server and the real cookie, because a refresh is part of it. */
import { wholeSite } from '../lib/whole-site.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite({});
const PAGE = '<!doctype html><html lang="en"><head><title>t</title></head><body><h1>Bakery</h1><p>Fresh every morning.</p></body></html>';
/* Every state the frame goes through, from the first line of the page on. */
const WATCH = () => {
  const w = window.__frames = [], seen = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
  const f = () => {
    if (document.body && document.getElementById('nav-crumb') && !document.documentElement.classList.contains('boot-bare')) {
      const c = document.getElementById('nav-crumb'), s = [seen('sb') ? 'main' : '', seen('ws-side') ? 'place' : '', seen('nav-crumb') ? c.textContent.trim() : ''].filter(Boolean).join(' ');
      if (w[w.length - 1] !== s) w.push(s);
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};
const frames = (page) => page.evaluate(() => { const w = window.__frames, l = w.splice(0, w.length - 1); return [...l, w[0]]; });
const state = (page) => page.evaluate(() => ({ tab: S.tab, win: !!document.getElementById('set-modal'), w: new URLSearchParams(location.search).get('w') || '', open: (document.querySelector('.ws-rec-row.on') || { textContent: '' }).textContent.trim() }));
const menu = async (page) => { await page.click('#nav-av'); await page.waitForSelector('.prof-menu'); return page.$$eval('.prof-menu .prof-item', a => a.map(b => b.textContent.trim())); };
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 }).then(() => true, () => false);

const PLACES = [
  { p: 'script', name: 'Coding', who: 'kim@example.com', id: 'ws_code', title: 'timer', drawn: '#dev-shell iframe', items: ['Settings', 'Usage', 'AMV in VS Code', 'API keys', 'Help', 'Sign out'],
    own: ['#pm-ws-vscode', '#pm-ws-keys'], cat: 'build' },
  { p: 'studio', name: 'Studio', who: 'lea@example.com', id: 'ws_design', title: 'A bakery page', drawn: '#studio-frame', items: ['Settings', 'Usage', 'Design DNA', 'Help', 'Sign out'], own: ['#pm-ws-dna'], cat: 'create' },
];
const parts = PLACES.map(({ p, name, who, id, title, drawn, items, own, cat }) => ({ title: name, run: async (ok) => {
  const v = await L.visitor(who, { init: WATCH }), { page } = v, only = 'place ' + name; await v.calm();
  await page.evaluate(([html]) => {
    const now = Date.now();
    _SESSIONS.unshift({ id: 'ws_design', kind: 'studio', title: 'Bakery page', updated: now, created: now, state: { artifacts: [{ id: 'a1', type: 'page', brief: 'A bakery page', html }], activeId: 'a1' } });
    _SESSIONS.unshift({ id: 'ws_code', kind: 'dev', title: 'Kitchen timer', updated: now, created: now, state: { log: [{ role: 'user', text: 'a timer' }, { role: 'ai', text: 'I made a timer.' }], project: { 'index.html': { content: html } }, activePath: 'index.html', name: 'timer' } });
    _persistSessions();
  }, [PAGE]);
  await page.evaluate((id) => _sessResume(id), id); await until(page, (q) => !!document.querySelector(q), drawn); await v.calm();
  await page.evaluate((q) => { document.querySelector(q).__same = 1; }, drawn); await frames(page);

  const got = await menu(page);
  ok(JSON.stringify(got) === JSON.stringify(items), 'the menu holds what belongs there, and nothing else', got);
  await page.keyboard.press('Escape'); ok(!await page.$('.prof-menu'), 'Escape closes it');
  await menu(page); await page.click('#pm-ws-settings'); await until(page, () => !!document.querySelector('#set-modal .set-title')); let s = await state(page);
  ok(s.tab === 'settings' && s.win && s.w === id && s.open === title, 'Settings opens over the project that is open', s);
  await page.click('#set-close'); await v.calm(300); s = await state(page);
  const same = await page.evaluate((q) => !!(document.querySelector(q) || {}).__same, drawn);
  ok(s.tab === p && !s.win && s.w === id && same, 'closing it takes the window away, no more: the preview was not drawn again', { ...s, same });
  const shown = await frames(page); ok(JSON.stringify(shown) === JSON.stringify([only]), 'and the main AMV was not there for a single frame', shown);
  for (const q of own) { await menu(page); await page.click(q); const there = await until(page, () => !!document.querySelector('#ovr > *, #set-modal .set-title')); ok(there, q.slice(7) + ' opens'); await page.evaluate(() => { closeOvr(); document.getElementById('set-close')?.click(); }); await v.calm(200); }
  ok((await state(page)).tab === p && JSON.stringify(await frames(page)) === JSON.stringify([only]), 'each over the same frame, and back in the same place');

  /* The language is one of the things the screen is drawn from. */
  await menu(page); await page.click('#pm-ws-settings'); await until(page, () => !!document.getElementById('set-close'));
  await page.evaluate(() => _setLanguage('es')); await until(page, () => T('Help') === 'Ayuda'); await page.click('#set-close'); await v.calm(300);
  ok(await page.evaluate((q) => { const f = document.querySelector(q); return !!f && !f.__same; }, drawn), 'after a new language it is drawn again');
  const es = await menu(page); ok(es.includes('Ajustes') || es.includes('Configuración'), 'and the menu speaks it', es); ok(!es.some(t => ['Settings', 'Usage', 'API keys', 'Help', 'Sign out'].includes(t)), 'the whole of it', es); await page.keyboard.press('Escape');
  await page.evaluate(() => _setLanguage('en')); await until(page, () => T('Help') === 'Help'); await v.calm(300); await frames(page);

  /* Refreshed on Settings: the same picture, from the first paint. */
  await menu(page); await page.click('#pm-ws-usage'); await until(page, () => !!document.getElementById('set-close')); await v.calm(300);
  await page.reload({ waitUntil: 'load' }); await until(page, (id) => window._BUNDLE_READY && S.tab === 'settings' && document.getElementById('set-close') && (document.querySelector('.ws-rec-row.on') || {}).textContent, id); await v.calm(); s = await state(page); let f = await frames(page);
  ok(s.tab === 'settings' && s.win && s.w === id && s.open === title && f.every(x => x === only), 'a refresh on Settings has the same place and project behind it, from the first frame', { ...s, f });
  await page.click('#set-close'); await v.calm(300); s = await state(page);
  ok(s.tab === p && s.w === id && s.open === title && !!await page.$(drawn), 'closed, somebody is in the project they left', s);

  await menu(page); await page.click('#pm-ws-help'); await until(page, () => !!document.querySelector('#vc .vi-help input, #vc .hc-q, #vc .vi-help h2, #vc h2')); s = await state(page); f = await frames(page);
  ok(s.tab === 'help' && !s.win && s.open === '' && f.every(x => x === only), 'Help is a page inside the same frame', { ...s, f });
  const asks = () => page.evaluate(() => ({ on: [...document.querySelectorAll('.hc-chip.on')].map(b => b.dataset.hcc).join(), groups: [...document.querySelectorAll('.hc-group:not([hidden])')].map(g => g.dataset.hcg).join() })), own1 = await asks();
  await page.fill('#faq-search', 'delete my account'); const wide = await asks(); await page.fill('#faq-search', ''); const all = await asks();
  ok(own1.on === cat && own1.groups === cat && wide.on === 'all' && wide.groups.length > 0 && all.groups.split(',').length > 5, 'it begins with the questions about ' + name + ', and a search looks through all of them', { own1, wide, all });
  await page.reload({ waitUntil: 'load' }); await until(page, () => window._BUNDLE_READY && S.tab === 'help' && document.querySelector('#ws-side .ws-nav-i')); await v.calm(); f = await frames(page);
  ok((await state(page)).tab === 'help' && f.every(x => x === only), 'and is after a refresh', f);
  await page.click('#nav-back'); await until(page, (q) => !!document.querySelector(q), drawn); s = await state(page);
  ok(s.tab === p && s.w === id && s.open === title, 'the arrow goes back to the project', s);

  /* By way of the plans, which are a page of their own, and back. */
  await page.evaluate(() => goSettings('billing')); await until(page, () => !!document.getElementById('set-close')); await page.evaluate(() => setTab('plans')); await v.calm(300); await page.goBack(); await until(page, () => S.tab === 'settings'); await v.calm(300); await frames(page); s = await state(page);
  ok(s.win && s.w === id && (await frames(page))[0] === only, 'back from the plans, Settings is over the same place again', s);
  await page.click('#set-close'); await v.calm(300); ok((await state(page)).tab === p, 'and closes to it');

  await page.click('#nav-back'); await v.calm(300); const main = await menu(page);
  ok((await frames(page)).pop().startsWith('main') && ['Upgrade plan', 'Team', 'Tasks', 'Connections', 'Memory'].every(x => main.includes(x)) && !main.includes('Design DNA') && !main.includes('AMV in VS Code'), 'in the main AMV the menu is the whole one', main);
  await page.click('#pm-settings'); await until(page, () => !!document.getElementById('set-close')); await v.calm(300); ok((await frames(page)).every(x => x.startsWith('main')), 'and Settings is over the chat');
  ok(!v.errors.length, 'no page errors', v.errors); await v.ctx.close();
} }));

/* Side by side, and said in order. */
const said = parts.map(() => []);
await Promise.all(parts.map(async (q, i) => { try { await q.run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 500)]); } }));
parts.forEach((q, i) => { section(q.title); said[i].forEach(a => ok(...a)); });
await L.close(); report(); done();

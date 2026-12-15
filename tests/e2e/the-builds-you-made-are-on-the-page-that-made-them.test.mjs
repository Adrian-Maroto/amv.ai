/* THE WORK WAS SAVED AND LISTED NOWHERE YOU WOULD LOOK FOR IT.

   Build has saved a session per project since it existed. The only place they
   appeared was the sidebar history, interleaved with chats and sorted by time,
   so finding last night's project meant recognising an auto-generated title
   among the day's conversations. On the surface that made them, they did not
   appear at all.

   And there was no way out of a project. Dev had two states - no work, and the
   work - so the only control that left a project was the one that starts a new
   one, which does not take you back to the list, it replaces what you had.
   Studio has had `atHome` for exactly this since it was built; Dev never did.

   What is asserted here is the loop somebody actually does: arrive, see what
   they made, open one, come back out, open another, and find the first still
   whole.

   Since Dec 10 the page that made them is Script's or Studio's library
   (docs/SCRIPT-STUDIO.md): Script lists code - apps and Lab work - and Studio
   lists designs, each newest first. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ apiBase: '' });
const { page, errors } = app;

/* Two finished builds, one design and one piece of Lab code, saved the way
   real ones are. */
const seed = () => page.evaluate(async () => {
  S.tab = 'dev';
  _DEV.log = [{ role: 'user', text: 'a snake game' }];
  _DEV.project = { 'index.html': { content: '<h1>snake</h1>' } };
  _sessFlush('dev'); _sessLeave('dev'); _resetToolState('dev');

  _DEV.log = [{ role: 'user', text: 'a todo app' }];
  _DEV.project = { 'app.js': { content: 'todo' } };
  _sessFlush('dev'); _sessLeave('dev'); _resetToolState('dev');

  _STUDIO.artifacts = [{ id: 'a1', brief: 'a pricing page', html: '<div>price</div>' }];
  _STUDIO.activeId = 'a1';
  _sessFlush('studio'); _sessLeave('studio'); _resetToolState('studio');

  _LAB.code = 'print("hi")';
  _sessFlush('lab'); _sessLeave('lab'); _resetToolState('lab');

  /* Said rather than left to the clock: three saves land in one millisecond
     and a sort on equal keys is arbitrary. Real builds are minutes apart. */
  const now = Date.now();
  const at = { 'a snake game': now - 4 * 60000, 'a todo app': now - 3 * 60000,
               'a pricing page': now - 2 * 60000, 'print("hi")': now - 60000 };
  (_SESSIONS || []).forEach(x => { if (at[x.title] != null) x.updated = at[x.title]; });
  _wsLibrary('script');
});
const waitLib = () => page.waitForSelector('.ws-lib', { timeout: 10000 });

/* What the library shows: each card's name and when it was last touched. */
const home = () => page.evaluate(() => ({
  rows: [...document.querySelectorAll('.ws-card')].map(c => ({
    title: c.querySelector('.ws-meta-t').textContent.trim(),
    when: c.querySelector('.ws-meta-s').textContent.trim(),
  })),
  heading: (document.querySelector('.ws-lib-t') || {}).textContent || '',
  library: !!document.querySelector('.ws-lib'),
  homeBtn: (() => { const e = document.getElementById('bld-home');
    return !!(e && e.getBoundingClientRect().height > 0); })(),
}));
const openCard = (title) => page.evaluate(async (t) => {
  const c = [...document.querySelectorAll('.ws-card')].find(x => x.querySelector('.ws-meta-t').textContent.trim() === t);
  c.querySelector('.ws-open').click();
  for (let i = 0; i < 40 && !document.getElementById('dev-shell'); i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 200));
}, title);

section('Script opens on its library, with what you made listed on it');
{
  await seed(); await waitLib();
  const h = await home();
  ok(h.library, 'the library is what you land on', h.library);
  ok(h.rows.length === 3, 'with the code made here listed - the two apps and the Lab code', h.rows.map(r => r.title));
  ok(h.rows.some(r => r.title === 'a todo app'), 'by name', h.rows.map(r => r.title));
  ok(h.rows.every(r => /Edited/.test(r.when)), 'and when it was last touched', h.rows.map(r => r.when));
  ok(!h.homeBtn, 'with no way back offered, because you are already there', h.homeBtn);
}

section('Each place lists its own work and nobody else’s');
{
  const dev = await home();
  ok(dev.rows.every(r => r.title !== 'a pricing page'), 'Script shows no design', dev.rows.map(r => r.title));
  ok(/^Your code$/.test(dev.heading), 'Coding shows it under Your code', dev.heading);
  await page.evaluate(() => _wsLibrary('studio')); await page.waitForTimeout(250);
  const studio = await home();
  ok(studio.rows.length === 1 && studio.rows[0].title === 'a pricing page',
     'Studio shows the design and no code', studio.rows.map(r => r.title));
  ok(/^Your designs$/.test(studio.heading), 'under its own heading, Your designs', studio.heading);
  await page.evaluate(() => _wsLibrary('script')); await page.waitForTimeout(250);
}

section('The newest is first, because that is the one you are looking for');
{
  const h = await home();
  ok(h.rows[0].title === 'print("hi")' && h.rows[1].title === 'a todo app', 'most recently touched at the top', h.rows.map(r => r.title));
}

section('Opening one gives you the project back');
{
  await openCard('a snake game');
  const r = await page.evaluate(() => ({ files: Object.keys(_DEV.project || {}), log: (_DEV.log || []).length,
    library: !!document.querySelector('.ws-lib'),
    /* The way out is the sidebar's Your code (owner, Dec 15: no Library
       button while you work). */
    homeBtn: (() => { const e = document.querySelector('#ws-side .ws-nav-i[data-ws="library"]'); return !!(e && e.getBoundingClientRect().height > 0); })() }));
  ok(r.files.includes('index.html'), 'the files are there', r.files);
  ok(r.log === 1, 'and the conversation that made them', r.log);
  ok(!r.library, 'the library gives way to the work', r.library);
  ok(r.homeBtn, 'and a way back out appears', r.homeBtn);
}

section('And you can always get back out, and into another one');
{
  /* A change the debounce has not written yet, then out at once: leaving must
     save it (see the history of this file - the autosave alone passed this
     with the flush deleted). */
  const back = await page.evaluate(async () => {
    _DEV.project['LAST_MINUTE.txt'] = 'written just before leaving';
    document.querySelector('#ws-side .ws-nav-i[data-ws="library"]').click();
    for (let i = 0; i < 40 && !document.querySelector('.ws-lib'); i++) await new Promise(r => setTimeout(r, 100));
    const listed = document.querySelectorAll('.ws-card').length;
    const library = !!document.querySelector('.ws-lib');
    const rec = (_SESSIONS || []).filter(x => x.kind === 'dev' && x.title === 'a snake game')[0];
    let restored = -1, restoredLog = -1, lastMinute = false;
    if (rec) {
      _sessResume(rec.id);
      await new Promise(r => setTimeout(r, 600));
      restored = Object.keys(_DEV.project || {}).length;
      restoredLog = (_DEV.log || []).length;
      lastMinute = Object.keys(_DEV.project || {}).includes('LAST_MINUTE.txt');
      const h = document.querySelector('#ws-side .ws-nav-i[data-ws="library"]');
      if (h) { h.click(); for (let i = 0; i < 40 && !document.querySelector('.ws-lib'); i++) await new Promise(r => setTimeout(r, 100)); }
    }
    return { library, rows: listed, restored, restoredLog, lastMinute, backOnList: document.querySelectorAll('.ws-card').length };
  });
  ok(back.library, 'the library comes back', back);
  ok(back.rows === 3, 'with the scripts still listed', back.rows);
  ok(back.restored >= 1, 'and leaving a build does not discard it - it is a door, not a bin', back);
  ok(back.restoredLog >= 1, 'the conversation comes back with it', back.restoredLog);
  ok(back.lastMinute, 'including a file written in the moment before leaving, which only saving on the way out catches', back);
  ok(back.backOnList === 3, 'and the library is where you are left', back.backOnList);

  await openCard('a todo app');
  const second = await page.evaluate(() => ({ files: Object.keys(_DEV.project || {}) }));
  ok(second.files.includes('app.js') && !second.files.includes('index.html'), 'and the next one opens, as itself', second.files);
}

section('Going back does not throw the first one away');
{
  await page.evaluate(async () => { document.getElementById('bld-home').click(); for (let i = 0; i < 40 && !document.querySelector('.ws-lib'); i++) await new Promise(r => setTimeout(r, 100)); });
  await openCard('a snake game');
  const r = await page.evaluate(() => ({ files: Object.keys(_DEV.project || {}) }));
  ok(r.files.includes('index.html'), 'the first build reopens intact', r.files);
}

section('A screen that is already new does not offer to make one');
{
  await page.evaluate(() => _wsNew('script'));
  await page.waitForSelector('#dev-shell.dev-blank', { timeout: 10000 });
  const box = await page.evaluate(() => { const b = document.getElementById('dev-new'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  ok(box && box.w === 0 && box.h === 0, 'the new-session screen has no New-session button on it', box);
}

section('Asking for something takes you out of the new-session screen');
{
  const r = await page.evaluate(async () => {
    const wasHome = !!document.querySelector('.dev-shell.dev-blank');
    _DEV.log.push({ role: 'user', text: 'now change it' });
    try { _devRenderLog(); } catch (e) {}
    await new Promise(r => setTimeout(r, 150));
    return { wasHome, nowHome: !!document.querySelector('.dev-shell.dev-blank') };
  });
  ok(r.wasHome, 'the new-session screen is showing beforehand', r);
  ok(!r.nowHome, 'and the work replaces it once there is work', r);
}

section('A first visit is an empty library that says what to do, not an empty heading');
{
  const r = await page.evaluate(async () => {
    _SESSIONS.length = 0; _resetToolState('dev');
    _wsLibrary('script');
    await new Promise(r => setTimeout(r, 200));
    return { cards: document.querySelectorAll('.ws-card').length, empty: !!document.querySelector('.ws-empty'),
             start: !!document.querySelector('.ws-empty .btn') };
  });
  ok(r.cards === 0 && r.empty, 'nothing listed, and a sentence saying so', r);
  ok(r.start, 'with a way to start', r);
}

ok(errors.length === 0, 'no console errors', errors);

await app.close();
if (report('the-builds-you-made-are-on-the-page-that-made-them') > 0) process.exitCode = 1;
done();

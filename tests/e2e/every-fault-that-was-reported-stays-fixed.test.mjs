/* EVERY FAULT THAT WAS REPORTED, CHECKED AGAINST THE FILE THE HOST SERVES.

   This file exists because of how the last round went. Fourteen things were
   reported, I fixed them, said they were done, and most of them were still
   broken - and the tests I had written agreed with me the whole time.

   Two reasons, both worth encoding rather than remembering.

   THE STUBS ANSWERED INSTANTLY. Every repaint then lands before the first
   frame, the browser coalesces them, and no entrance animation ever replays.
   Any implementation passes that, including doing nothing. The flicker only
   exists when the server takes time, so every case here is driven against a
   backend with a REAL delay.

   AND THE TESTS DROVE THE SOURCE. The thing a person opens is
   `public/index.html` - one built file, minified, with the CSS and JS inlined.
   Testing the modules proves the modules. This serves the published folder
   itself, so what is measured is what is served.

   It is deliberately one file covering unrelated screens, which is not how the
   rest of the suite is organised. It is not a unit of behaviour; it is the
   owner's list, and the point of it is that the list is checked as a list. */
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, extname } from 'path';
import { LAUNCH, armGeom } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(ROOT, 'public');
ok(existsSync(join(PUB, 'index.html')), 'the published folder exists to be tested');

const TYPES = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
                '.css':'text/css', '.json':'application/json', '.png':'image/png',
                '.webmanifest':'application/manifest+json' };
const srv = createServer((req, res) => {
  const p = (req.url || '/').split('?')[0];
  const f = join(PUB, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (f.startsWith(PUB) && existsSync(f) && statSync(f).isFile()) {
    res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
    return res.end(readFileSync(f));
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(readFileSync(join(PUB, 'index.html')));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const URL_ = 'http://127.0.0.1:' + srv.address().port + '/';

const browser = await chromium.launch(LAUNCH);
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await armGeom(page);
await page.goto(URL_, { waitUntil: 'load' });
await page.waitForTimeout(700);

/* Signed in, on a paid plan, with a backend that takes 400ms to answer -
   which is the condition every one of these faults needs to appear. */
await page.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  S.user = { name: 'Test', email: 'test@amv.dev', ini: 'T' };
  goApp();
  saveStr('amv_plan', 'pro');
  document.getElementById('ck')?.remove();
  document.querySelector('.cc-banner')?.remove();
  AMV_API.base = 'https://stub.amv.dev'; AMV_API.token = 't';
  const slow = (v) => async (...a) => {
    await new Promise(r => setTimeout(r, 400));
    return typeof v === 'function' ? v(...a) : v;
  };
  AMV_API.listAuto    = slow({ items: [] });
  AMV_API.listHandoff = slow({ items: [] });
  AMV_API.crewPopular = slow({ enough: false, total: 6, need: 25 });
  AMV_API.connectList = slow({ configured: true, items: [],
    providers: [{ id: 'google', name: 'Google', ready: true, scopes: ['mail.read', 'calendar.read'] }] });
  AMV_API.everyday    = slow((cc) => ({ name: cc === 'UZ' ? 'Uzbekistan' : cc, countries: ['US', 'UZ'],
    local: [{ id: cc.toLowerCase() + '_a', icon: '.', title: cc + ' paperwork', desc: 'Only in ' + cc + '.', needs: 'Email' }] }));
  AMV_API.connectors  = slow({ ok: true, q: '', cursor: '', servers: [] });
  AMV_API.toggleJob   = slow({ ok: true });
  window.__an = [];
  document.addEventListener('animationstart', (e) => {
    if ((document.getElementById('set-modal') || document.getElementById('vc')).contains(e.target)) window.__an.push(e.animationName);
  }, true);
});

const arrive = (tab) => page.evaluate(async (t) => {
  setTab('chat'); await new Promise(r => setTimeout(r, 350));
  window.__an = [];
  setTab(t); await new Promise(r => setTimeout(r, 2400));
  return window.__an.filter(a => a === 'viewEnter').length;
}, tab);

/* A SECOND RENDER, FORCED, BECAUSE WAITING FOR ONE PROVES NOTHING ON HALF
   THE TABS.

   `arrive` below only sees a replay where the view actually re-renders itself,
   and that means where it FETCHES: Crew, Handoff and Connections load data and
   paint again when it lands. Build and Chat render synchronously and never
   repaint here, so "arrives once" was true for them whatever the code did -
   proved by deleting the suppression and watching only crew, handoff and
   integrations fail while build, chat, lab and billing stayed green.

   Two of those - build and chat - are tabs the flicker was reported on, so a
   vacuous pass there is the whole problem this file exists to stop. The fix is
   to stop waiting for a repaint and cause one: `renderView()` is the dispatch
   the app itself re-runs when data arrives, so calling it is the same event,
   minus the wait. The entrance must not play again. */
const repaint = (tab) => page.evaluate(async (t) => {
  setTab(t); await new Promise(r => setTimeout(r, 1200));
  window.__an = [];
  renderView(); await new Promise(r => setTimeout(r, 900));
  return window.__an.filter(a => a === 'viewEnter').length;
}, tab);

section('1. Opening a screen does not play its entrance twice');
{
  for (const t of ['crew', 'handoff', 'build', 'chat', 'lab', 'integrations', 'billing']) {
    const n = await arrive(t);
    ok(n <= 1, t + ' arrives once', String(n));
  }
  for (const t of ['crew', 'handoff', 'build', 'chat', 'lab', 'integrations', 'billing']) {
    const n = await repaint(t);
    ok(n === 0, t + ' does not replay its entrance when it repaints', String(n));
  }
}

section('2. Lab is one scroll, and its actions are reachable on a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await page.evaluate(async () => {
    _LAB.code = ''; _LAB.atHome = false; setTab('lab');
    await new Promise(x => setTimeout(x, 600));
    const shell = document.getElementById('lab-shell');
    const entry = document.getElementById('lab-entry');
    return { inner: entry.scrollHeight - entry.clientHeight,
             page: shell.scrollHeight - shell.clientHeight };
  });
  ok(r.inner <= 1, 'the entry is not a scroller inside a scroller', JSON.stringify(r));
  await page.mouse.move(195, 500);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 120);
  await page.waitForTimeout(200);
  const reach = await page.evaluate(() => {
    const a = document.getElementById('lab-entry-acts').getBoundingClientRect();
    const sh = document.getElementById('lab-shell');
    return { bottom: Math.round(a.bottom), h: window.innerHeight,
             moved: Math.round(sh.scrollTop), fits: sh.scrollHeight <= sh.clientHeight + 1 };
  });
  ok(reach.moved > 0 || reach.fits, 'a wheel scrolls the page itself (or it all fits)', JSON.stringify(reach));
  ok(reach.bottom <= reach.h, 'and the actions come into view', JSON.stringify(reach));
  await page.setViewportSize({ width: 1280, height: 900 });
}

/* Since Dec 10 Build is Script and Studio, each with a new-session screen of
   its own; Lab has no home (a Lab session saved before still opens, in
   Script). The two new-session screens are what must not jump. */
section('3. Script and Studio start new work the same way, so nothing jumps');
{
  const where = {};
  for (const m of ['code', 'design']) {
    where[m] = await page.evaluate(async (mm) => {
      _DEV.atHome = true; _STUDIO.atHome = true; _LAB.atHome = true;
      setBuildMode(mm); await new Promise(x => setTimeout(x, 600));
      /* MEASURED FROM THE HEADING, NOT FROM THE FIRST DESCENDANT.

         Build's root is `.dev-shell` and its child `.dev-chat-pane` fills the
         height by construction, so "the first descendant" always starts at
         zero whatever the content does - a measurement that cannot tell a
         centred entry from a top-aligned one. Every one of the three renders
         `.build-head`, and where THAT sits is the thing being claimed. */
      const root = document.querySelector('#vc > *');
      const rr = root.getBoundingClientRect();
      const head = root.querySelector('.build-head');
      const kids = [...root.querySelectorAll('*')].filter(e => e.getBoundingClientRect().height > 6);
      const bot = Math.max(...kids.map(e => e.getBoundingClientRect().bottom));
      return { above: head ? Math.round(head.getBoundingClientRect().top - rr.top) : -1,
               overflow: Math.round(bot - rr.bottom),
               scrollable: Math.round(root.scrollHeight - root.clientHeight),
               overflowY: getComputedStyle(root).overflowY };
    }, m);
  }
  /* REACHABLE, NOT "FITS". The first version of this demanded overflow <= 0,
     and it is worth saying why that was the wrong claim rather than just
     loosening it.

     The three entries share one top offset - that is the whole fix for the
     jump - and Studio's entry is the tall one. Any offset large enough to
     answer "it is way too high, move it down" is by definition an offset the
     tall entry cannot absorb on a short window. "Fits" is therefore not a
     property all three can have at once, and a rule that demands it is a rule
     that gets deleted the first time somebody adds a line of copy.

     What must never happen is content a person cannot get to. That is a real
     fault this codebase has already paid for once, with a modal whose Save
     button sat 250px below a centred box that would not scroll to it. So the
     claim is: it fits, or it scrolls far enough to reach the part that does
     not. Verified by mutation - setting the container to overflow:hidden with
     content past the edge fails this line. */
  for (const m of ['code', 'design']) {
    const w = where[m];
    const reachable = w.overflow <= 0
      || (/(auto|scroll)/.test(w.overflowY) && w.scrollable >= w.overflow);
    ok(reachable, m + ' keeps every part of the entry reachable', JSON.stringify(w));
  }
  /* TWO CLAIMS, BECAUSE ONE OF THEM DOES NOT DISTINGUISH ANYTHING.

     "They start within a screenful of each other" is true when all three are
     centred AND when all three are pinned to the top - so on its own it passes
     with the centring deleted, which is exactly how the last round's tests
     agreed with a broken product. Verified by deleting it: the suite stayed
     green. The second claim is the one that bites, and it is the owner's actual
     words - "way too high ... needs to move more down". */
  const tops = ['code', 'design'].map(m => where[m].above);
  /* 24, not 140. The first number here was 140 - "within a screenful" - and it
     passed a real 57px jump: the rule had been written in the middle of the
     stylesheet, so Design lost it to a later `!important` and measured 81 / 24
     / 81 while this line called it fine. A threshold loose enough to pass the
     defect it guards is the same useless assertion as before, wearing a
     number. All three take ONE rule, so the honest expectation is that they
     agree exactly; 24 is slack for a border or a rounded margin, not room for
     a different rule to win. */
  ok(Math.max(...tops) - Math.min(...tops) < 24,
     'and they start at the same place, because one rule sets both',
     tops.join(' / '));
  for (const m of ['code', 'design']) {
    ok(where[m].above > 20,
       m + ' is not slammed against the top of the window', JSON.stringify(where[m]));
  }
}

section('4. A design in Recents opens, and Your library goes to the library');
{
  const r = await page.evaluate(async () => {
    _STUDIO.artifacts = [{ id: 'a1', name: 'D', type: 'page', html: '', brief: 'a poster', history: [] }];
    _STUDIO.activeId = 'a1'; _sessTouch('studio');
    await new Promise(x => setTimeout(x, 1600));
    const id = (_SESSIONS.find(s => s.kind === 'studio') || {}).id;
    setTab('chat'); await new Promise(x => setTimeout(x, 250));
    _sessResume(id); await new Promise(x => setTimeout(x, 700));
    const opened = !!document.querySelector('.studio-canvas');
    const exit = !!document.getElementById('bld-home');
    /* Studio's own left bar since Dec 10; AMV's sidebar steps aside. */
    const b = document.querySelector('#ws-side .ws-nav-i[data-ws="library"]');
    if (b) b.click();
    await new Promise(x => setTimeout(x, 700));
    /* Leaving saves it to Recents and lets it go (Dec 15), so "kept" is
       read where it now lives - its saved session. */
    const rec = (_SESSIONS || []).find(s => s.id === id);
    return { opened, exit, home: (document.querySelector('#vc > *') || {}).className || '',
             kept: ((rec && rec.state && rec.state.artifacts) || []).length };
  });
  ok(r.opened, 'resuming a design opens its canvas, not the homepage', r.opened);
  ok(r.exit, 'and there is a way out of it', r.exit);
  ok(/ws-lib/.test(r.home), 'pressing Your library lands on the library', r.home);
  ok(r.kept > 0, 'without throwing the design away', String(r.kept));
}

section('5. Crew: the country changes the jobs, and its own lead them');
{
  /* One list since Nov 15: the heading names the country, its own jobs lead,
     and choosing another country redraws both. */
  const r = await page.evaluate(async () => {
    setTab('crew'); await __amvCards();
    const uni = new Set(_cwUniversalJobs().map(j => j.id));
    const lead = (cc) => [...document.querySelectorAll('#cj-grid .cj-card-b')].slice(0, 5).map(b => b.dataset.darg)
      .filter(id => !uni.has(id) && new RegExp('^(top|cc|ev)_' + cc + '_').test(id)).length;
    (_cwSetCountry('UZ'), renderCrewView()); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    const uz = { h: (document.getElementById('cx-jobs-h') || {}).textContent || '', lead: lead('uz') };
    (_cwSetCountry('JP'), renderCrewView()); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    const jp = { h: (document.getElementById('cx-jobs-h') || {}).textContent || '', lead: lead('jp') };
    const page_ = document.querySelector('.crew-page');
    const kids = [...page_.children];
    return { uz, jp, last: kids.indexOf(document.getElementById('cj-jobs')) === kids.length - 1 };
  });
  ok(/Uzbekistan/.test(r.uz.h) && r.uz.lead === 5, 'choosing Uzbekistan heads the list for it, its own five first', r.uz);
  ok(/Japan/.test(r.jp.h) && r.jp.lead === 5, 'and choosing Japan changes them again', r.jp);
  ok(r.last, 'and nothing follows the catalogue', r.last);
}

section('6. Deciding on a job does not need a scroll, and connecting asks for nothing');
{
  const r = await page.evaluate(async () => {
    const j = (_cwJobs() || []).slice()
      .sort((a, b) => ((b.prompt || '') + (b.desc || '')).length - ((a.prompt || '') + (a.desc || '')).length)[0];
    cwPeek(j.id); await new Promise(x => setTimeout(x, 400));
    const panel = document.querySelector('.cwp');
    const go = document.getElementById('cwp-go');
    const pr = panel.getBoundingClientRect(), gr = go.getBoundingClientRect();
    const onScreen = gr.bottom <= window.innerHeight && gr.top >= 0 && gr.bottom <= pr.bottom + 1;
    closeOvr(); await new Promise(x => setTimeout(x, 200));
    openCrewConnect('inbox_digest'); await new Promise(x => setTimeout(x, 400));
    const el = document.querySelector('.cwc');
    const out = { onScreen, screen: !!el,
                  title: (document.querySelector('.cwc-t') || {}).textContent || '',
                  fields: el ? el.querySelectorAll('input,textarea').length : -1 };
    closeOvr();
    return out;
  });
  ok(r.onScreen, 'the decision is on the screen when the job opens', r.onScreen);
  ok(r.screen && /^Connect .+$/.test(r.title.trim()) && !/gmail/i.test(r.title),
     'connecting opens a screen that names the account', r.title.trim());
  ok(r.fields === 0, 'and asks for no credential here - the sign-in is at the provider', String(r.fields));
}

section('7. Billing says the plan once, and Help promises nothing removed');
{
  const r = await page.evaluate(async () => {
    setTab('billing'); await new Promise(x => setTimeout(x, 900));
    const t = ((document.getElementById('set-modal') || document.getElementById('vc')).textContent || '').replace(/\s+/g, ' ');
    const cards = document.querySelectorAll('#vc .ss2').length;
    const boxed = [...document.querySelectorAll('#vc .ss2')]
      .filter(e => getComputedStyle(e).borderTopWidth !== '0px'
                && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length;
    /* The questions arrive from help-faqs.js; without waiting for them, "Help
       promises nothing removed" would pass on a Help screen with no answers. */
    setTab('help');
    for (let i = 0; i < 100 && !Array.isArray(window._FAQS); i++) await new Promise(x => setTimeout(x, 50));
    await new Promise(x => setTimeout(x, 600));
    const h = ((document.getElementById('set-modal') || document.getElementById('vc')).textContent || '').replace(/\s+/g, ' ');
    return { dup: (t.match(new RegExp('\\$' + PLANS.pro.price + '\\b', 'g')) || []).length, manage: /Manage billing/.test(t),
             dash: /Started -|Renews -/.test(t), cards, boxed,
             promises: /image and video generation|Images, video/i.test(h), faqs: document.querySelectorAll('.faq-q').length };
  });
  ok(r.manage, 'billing offers the one action that matters');
  ok(r.dup <= 1, 'and states the price once rather than twice', String(r.dup));
  ok(!r.dash, 'with no bare dash where a date should be', r.dash);
  ok(r.boxed <= 1, 'one surface, not a stack of boxes', r.boxed + ' of ' + r.cards);
  ok(r.faqs > 0 && !r.promises, 'Help, with its answers loaded, no longer offers a feature AMV removed', [r.faqs, r.promises]);
}

section('9. The round after that one');
{
  /* REBUILDS, NOT ANIMATIONS. "crew and handoff still lag" came after the
     entrance-animation fix, because the animation was the symptom. Measured on
     the published build against a 700ms backend, opening Crew replaced the
     whole view four times in 900ms and Handoff twice - each one throwing the
     DOM away, losing scroll and focus. Counting full replacements of the view
     container is counting the thing that actually costs. */
  const rebuilds = (tab) => page.evaluate(async (t) => {
    setTab('chat'); await new Promise(r => setTimeout(r, 300));
    const vc = (document.getElementById('set-modal') || document.getElementById('vc'));
    let n = 0;
    const obs = new MutationObserver(ms => { for (const m of ms)
      if (m.type === 'childList' && m.target === vc) n++; });
    obs.observe(vc, { childList: true });
    setTab(t); await new Promise(r => setTimeout(r, 2500));
    obs.disconnect();
    return n;
  }, tab);
  ok(await rebuilds('handoff') <= 1, 'Handoff draws itself once, not twice');
  /* FIRST OPEN, THEN EVERY OPEN AFTER, BECAUSE THEY ARE DIFFERENT CLAIMS.

     Crew starts two loads on every render and each one used to redraw the whole
     screen when it resolved, whatever came back - so opening it rebuilt the
     view three times on a slow backend and again every time you returned.

     The first open genuinely has new data arriving and is allowed to show it.
     What was never justified is the SECOND open: the automations and connected
     accounts are the same ones, and rebuilding the screen to display what is
     already on it is what "crew still buffers" describes. It redraws only when
     the answer differs from the one on screen, so returning costs one paint. */
  await rebuilds('crew');
  ok(await rebuilds('crew') <= 1,
     'and Crew stops rebuilding itself when nothing came back changed');

  /* The divider between the controls and the work. It asked for var(--bd),
     which is redefined further down to 7% white - a hairline, and the reason
     it read as faded. --bdl is the token for a border meant to be seen. */
  const bar = await page.evaluate(async () => {
    setTab('build'); setBuildMode('lab'); await new Promise(r => setTimeout(r, 700));
    const e = document.querySelector('.lab-bar');
    return e ? getComputedStyle(e).borderBottomColor : 'absent';
  });
  ok(!/0\.0[0-9]\)|, 0\.1\)/.test(bar) && bar !== 'absent',
     'the line under the controls is a border, not a hairline', bar);

  /* Billing. A definition list is a place for answers, and this one printed
     "Not recorded on this device" and "Open Manage billing for the exact
     date" into two of its rows. Absent is the right answer when there is no
     answer - the processor's portal is the authority and is one button away. */
  const bill = await page.evaluate(async () => {
    setTab('billing'); await new Promise(r => setTimeout(r, 900));
    const vc = (document.getElementById('set-modal') || document.getElementById('vc'));
    const t = (vc.textContent || '').replace(/\s+/g, ' ');
    const fine = vc.querySelector('p.bill-acts-s');
    return { apologies: /Not recorded on this device|Open Manage billing for the exact date/.test(t),
             badges: vc.querySelectorAll('.sec-item').length,
             emoji: /🔒|🛡️|🔑|📡/.test(t),
             emptyLedger: /Nothing has been recorded in this browser/.test(t),
             fineIsBlock: fine ? getComputedStyle(fine).display : 'absent',
             manage: /Manage billing/.test(t) };
  });
  ok(bill.manage, 'billing still offers the one action that matters');
  ok(!bill.apologies, 'no row answers with an apology instead of a fact');
  ok(bill.badges === 0 && !bill.emoji, 'the emoji reassurance cards are gone from settings',
     String(bill.badges));
  ok(!bill.emptyLedger, 'an empty local ledger says nothing rather than explaining itself');
  /* That note lived under the upgrade rows, which moved to the plans page
     with Change plan; where it is drawn at all it must still sit under its
     button. */
  ok(bill.fineIsBlock === 'block' || bill.fineIsBlock === 'absent', 'the fine print sits under the button, not beside it',
     bill.fineIsBlock);

  /* Connections: a door per topic, and nothing fetched until one is opened.

     WHAT THIS BLOCK USED TO CHECK, since the requirement was replaced rather
     than met: five tiles per topic across twenty-six topics, with the way into
     the rest at the END of each row. That was asked for, built, and then asked
     to be taken away - "remove the things below the search bar entirely",
     "none of the thing that it says now" - because the rows each fired their
     own registry request as they painted, which buried the page in skeletons,
     tripped the route's own rate limit, and repainted the node the search box
     lived in while somebody was typing into it.

     The claim that survives is about the topic list: every topic is named,
     carries the query it really runs, and is a way in. The claim about tiles
     moved to the page behind the door, where the tiles now are. */
  /* Every connection tested here (Build 26 audit A009): the overview's topics
     are the topics that hold an offered connection. */
  await offerOnPage(page, '*');
  const dir = await page.evaluate(async () => {
    AMV_API.connectors = async (o) => {
      await new Promise(r => setTimeout(r, 60));
      const q = (o && o.q) || 'x', lim = (o && o.limit) || 48, out = [];
      for (let i = 0; i < lim; i++) out.push({ id: '@a/' + q + '-' + i, name: q + ' ' + i,
        version: '1.0.0', description: 'd', runtime: { command: 'npx', args: ['-y', '@a/' + q + '-' + i] } });
      return { ok: true, q, cursor: '', servers: out };
    };
    /* The cache is cleared and the stub installed BEFORE the first render.
       Without that every row answers from whatever was already fetched, comes
       back empty, and the count assertions below pass on nothing - which is
       what happened the first time this was written. */
    /* `_cdirReset()` only forgets which PAGE is showing. What has to go is the
       answer cache and the "already asked" set, both of which still hold the
       empty result from the stub installed at the top of this file. */
    try { _cdirReset();
      Object.keys(_cdir).forEach(k => delete _cdir[k]);
      Object.keys(_cdirTried).forEach(k => delete _cdirTried[k]);
    } catch (e) {}
    setTab('integrations'); await new Promise(r => setTimeout(r, 2600));
    /* Every topic is a section of the Email shape. The registry behind it is
       no longer a link under each one - it is reached by searching, or from a
       Crew job that needs an app - so a topic is counted by its heading, and
       its query is the one the list itself carries. */
    /* The app topics only. Since Nov 15 the country's own services join
       these sections, and add two topics apps have none of (Government &
       paperwork, Going out) - those are the country's, counted elsewhere. */
    const extra = Object.keys(typeof CC_EXTRA_TOPICS !== 'undefined' ? CC_EXTRA_TOPICS : { gov: 1, out: 1 });
    const secs = [...document.querySelectorAll('#int-catalog > .ss2')].filter(s => extra.indexOf(s.dataset.topic) < 0);
    const overview = { cats: secs.length,
      queries: AMV_APP_CATS.map(c => c.q),
      named: secs.filter(s => s.querySelector('h3')).length,
      doors: document.querySelectorAll('#int-catalog [data-dact="cdirAll"]').length,
      tiles: document.querySelectorAll('.cdir-tile').length,
      rows: document.querySelectorAll('.cdir-row').length };
    /* And then the page the search opens, which is where the tiles went. */
    cdirAll(AMV_APP_CATS[0].q);
    await new Promise(r => setTimeout(r, 900));
    return Object.assign(overview, {
      full: !!document.querySelector('.cdir-full'),
      behind: document.querySelectorAll('.cdir-full .cdir-tile').length });
  });
  /* THIRTY-TWO, and the number is worth keeping exact rather than loosening
     to a minimum. The reported fault was fifteen where twenty were asked for,
     and an assertion that only checks "enough" cannot notice the next time
     topics go missing - which is precisely how that fault arrived. It moved
     to thirty-two when the page became one list of app topics, each ending in
     its own door, and it moves again only when that list is deliberately
     grown. That is the point of pinning it. */
  /* Twenty-two since Dec 19: Connections lists offered connections only
     (Build 26 audit A001), and twenty-two topics hold one. */
  ok(dir.cats === 22, 'twenty-two topics, each holding an offered connection', String(dir.cats));
  ok(dir.named === dir.cats, 'every one of them is named', dir.named + ' of ' + dir.cats);
  ok(dir.doors === 0, 'and none sends people into the unvetted registry from the overview', String(dir.doors));
  /* THE LAG, AS AN ASSERTION. Nothing is drawn from the registry on the
     overview, which means nothing was asked for, which is why the search box
     is usable and the page is instant. */
  ok(dir.tiles === 0 && dir.rows === 0, 'and nothing is fetched or drawn until a door is opened',
     dir.tiles + ' tiles / ' + dir.rows + ' rows');
  /* Not `>= 0`, which would pass against a page that fetched nothing - the
     mistake the old version of this block records. The tiles have to really
     be there, behind the door. */
  ok(dir.full && dir.behind > 5,
     'and behind one there are far more than the five a row used to show', String(dir.behind));

  /* The connector note. A paragraph of warning gets read as boilerplate and
     skipped; the facts it spelled out are on the panel as facts. What is left
     is the one thing they do not say. */
  const note = await page.evaluate(async () => {
    const t = document.querySelector('.cdir-grid > *'); if (!t) return '(no tile)';
    t.click(); await new Promise(r => setTimeout(r, 600));
    const w = document.querySelector('.cdir-warn');
    const s = w ? w.textContent.trim() : '';
    try { closeOvr(); } catch (e) {}
    return s;
  });
  ok(note.length > 0 && note.length < 160,
     'the connector note is a line, not a paragraph', String(note.length));
  ok(/AMV/.test(note) && /didn/.test(note),
     'and it still says AMV did not write it', note);
}

section('10. The home screen leaves when you leave it');
{
  /* REPORTED THREE TIMES WITH A SCREENSHOT, AND I FAILED TO REPRODUCE IT TWICE
     BECAUSE I DROVE THE WRONG PATH - opening a session, resuming one, pressing
     the sidebar. None of those flip the class without re-rendering.

     The one that does is the transition a person actually makes: paste code on
     the Lab home and press an action. `setBlank()` drops `lab-blank` and the
     working screen appears, but the recents block was only CONDITIONALLY
     RENDERED, so nothing tells it to go and it sits on top of the editor. This
     drives that exact path. */
  const r = await page.evaluate(async () => {
    setTab('lab'); await new Promise(x => setTimeout(x, 400));
    _LAB.code = 'console.log("first")'; _LAB.atHome = false; renderLabView();
    await new Promise(x => setTimeout(x, 300));
    document.getElementById('lab-new').click();
    await new Promise(x => setTimeout(x, 800));
    const seen = (sel) => {
      const e = document.querySelector(sel); if (!e) return 0;
      return Math.round(e.getBoundingClientRect().height);
    };
    const paste = document.getElementById('lab-paste');
    paste.value = 'function v(){}';
    paste.dispatchEvent(new Event('input', { bubbles: true }));
    const go = document.querySelector('#lab-entry-acts [data-go]');
    if (go) go.click();
    await new Promise(x => setTimeout(x, 1000));
    return { recents: seen('.bld-recents'), split: seen('.lab-split') };
  });
  /* The list of past work moved to Script's library on Dec 10, so there is no
     list on this screen at all; what still matters is that none sits on top. */
  ok(r.split > 0, 'and pressing an action opens the editor', String(r.split));
  ok(r.recents === 0, 'and that list is gone, not sitting on top of the editor',
     JSON.stringify(r));

  /* THE SAME DEFECT IN THE OTHER DIRECTION, REPORTED THE MOMENT THE ABOVE
     SHIPPED: "add x for dev and lab now cus now it doesnt show".

     The way back to Build was gated on the render-time value of the same
     blank/working question, so on the runtime flip it was never put in the DOM
     at all - a session you could start and not get out of. Both directions are
     checked here because fixing one of them is what created the other. */
  const out = await page.evaluate(async () => {
    const vis = (id) => {
      const e = document.getElementById(id); if (!e) return -1;
      return Math.round(e.getBoundingClientRect().height);
    };
    setTab('lab'); await new Promise(x => setTimeout(x, 400));
    _resetToolState('lab'); _LAB.atHome = true; renderLabView();
    await new Promise(x => setTimeout(x, 400));
    const atHome = vis('bld-home');
    const paste = document.getElementById('lab-paste');
    paste.value = 'function v(){}';
    paste.dispatchEvent(new Event('input', { bubbles: true }));
    const go = document.querySelector('#lab-entry-acts [data-go]');
    if (go) go.click();
    await new Promise(x => setTimeout(x, 900));
    const working = vis('bld-home');
    const btn = document.getElementById('bld-home');
    if (btn) btn.click();
    await new Promise(x => setTimeout(x, 900));
    const root = document.querySelector('#vc > *');
    return { atHome, working, landed: root ? root.className : '' };
  });
  ok(out.atHome <= 0, 'the Lab home offers no way back from nothing', String(out.atHome));
  ok(out.working > 0, 'and once there is work, there is a way out of it', String(out.working));
  ok(/ws-lib/.test(out.landed), "which goes to Script's library", out.landed);
}

section('11. A second build is a second build');
{
  /* "click build and make one, then go back, then go to build again and make
     another - it should not be part of the same chat".

     The way back ran `_sessFlush`, which writes the work to Recents and leaves
     it BOUND as the active session, and nothing cleared the working state. So
     the next build inherited the previous conversation and then saved itself
     over the session it inherited from - losing the first one's later turns.
     `_sessLeave` is the primitive that already meant flush-then-unbind. */
  const r = await page.evaluate(async () => {
    setTab('build'); setBuildMode('code');
    await new Promise(x => setTimeout(x, 700));
    _DEV.log = [{ role: 'user', text: 'FIRST BUILD' }, { role: 'ai', text: 'made it' }];
    _DEV.atHome = false;
    try { _devRenderLog(); } catch (e) {}
    _sessTouch('dev');
    await new Promise(x => setTimeout(x, 900));
    const before = _DEV.log.length;
    document.getElementById('bld-home').click();
    await new Promise(x => setTimeout(x, 900));
    const saved = _SESSIONS.filter(s => s.kind === 'dev').length;
    const cleared = _DEV.log.length;
    _DEV.log.push({ role: 'user', text: 'SECOND BUILD' });
    return { before, cleared, saved, texts: _DEV.log.map(m => m.text) };
  });
  ok(r.before === 2, 'the first build has a conversation', String(r.before));
  ok(r.saved >= 1, 'and going back keeps it in Recents', String(r.saved));
  ok(r.cleared === 0, 'and leaves nothing behind in the working state', String(r.cleared));
  ok(!r.texts.some(t => /FIRST BUILD/.test(t)),
     'so the next build is its own conversation', r.texts.join(' | '));
}

section('8. Nothing threw while all of that happened');
{
  ok(errors.length === 0, 'no page errors across every screen', errors.slice(0, 4).join(' | '));
}

await browser.close();
srv.close();
if (report('every-fault-that-was-reported-stays-fixed') > 0) process.exitCode = 1;
done();

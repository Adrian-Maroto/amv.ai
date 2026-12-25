/* CODING AND STUDIO HAVE ONE BAR (owner, Dec 13, queue items 10-11: "the top
   bars are too tall and clunky"; recommendation approved Dec 15).

   In a project, AMV's own bar and the session's bar used to stack - 48px and
   another 48px - before any work showed. Now the session's controls (Library,
   Preview / Code, Download, GitHub) sit IN AMV's top bar, at its right, and
   the work starts right under it. They are placed against the measured ends
   of that bar, so they never run under the logo, the bell, the theme switch
   or the account. Studio is a canvas: the design takes the screen beside a
   slim conversation. On a phone each keeps its own switch, and Studio shows
   one pane at a time - the conversation, or the design. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const openCoding = (page) => page.evaluate(async () => {
  _wsLibrary('script'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
  _wsNew('script'); for (let i = 0; i < 50 && !document.getElementById('dev-shell'); i++) await new Promise(r => setTimeout(r, 100));
  _DEV.log = [{ role: 'user', text: 'Make a bakery site' }, { role: 'ai', text: 'I made it.' }];
  _devSetFile('bakery/index.html', '<body style="font-family:sans-serif"><h1>Rosa Bakery</h1></body>'); _DEV.activePath = ''; renderCodeView();
});
const openStudio = (page) => page.evaluate(async () => {
  window._wsNew('studio'); await new Promise(x => setTimeout(x, 800));
  const a = _studioNewArtifact('Poster', 'page', 'a poster for a bakery'); a.html = '<body style="margin:0;background:#f4e9dc"><h1>Rosa Bakery</h1></body>';
  a.history = [{ brief: 'a poster for a bakery', html: a.html, ts: Date.now() }]; _STUDIO.atHome = false; renderDesignView();
});
/* Where everything is: the top bar's two ends, the lifted bar, each control
   in it (and whether a press there lands on it), and where the work begins. */
const measure = (page, sel) => page.evaluate((sel) => {
  const R = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
  const nav = document.getElementById('anav'), bar = document.querySelector(sel.bar);
  const hits = [...bar.querySelectorAll('button, select')].filter(b => b.getBoundingClientRect().width > 0).map(b => { const r = b.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { n: (b.getAttribute('aria-label') || b.textContent || b.id).trim(), hit: !!at && (at === b || b.contains(at)) }; });
  const work = document.querySelector(sel.work);
  return { nav: R(nav), l: R(nav.querySelector('.nav-l')), rr: R(nav.querySelector('.nav-r')), bar: R(bar), hits, work: work ? R(work) : null,
    extra: sel.extra ? [...document.querySelectorAll(sel.extra)].filter(e => e.getBoundingClientRect().height > 0).length : 0,
    side: sel.side ? R(document.querySelector(sel.side)) : null };
}, sel);
/* Only the place's name: no AMV name, no Library button, no badge. */
const quiet = (page) => page.evaluate(() => {
  const shown = (e) => !!e && e.getBoundingClientRect().width > 0;
  const crumb = document.getElementById('nav-crumb');
  return { name: crumb ? crumb.innerText.trim() : '', brand: shown(document.getElementById('app-brand')),
    library: [...document.querySelectorAll('.bld-home, .mv-back')].some(shown), badge: [...document.querySelectorAll('.build-bar .dev-badge')].some(shown) };
}).then(r => (/^(Coding|Studio)$/.test(r.name) && !r.brand && !r.library && !r.badge) || r);
const CODING = { bar: '.dev-chat-pane > .build-bar', work: '#dev-log' };
const STUDIO = { bar: '.studio-bar', work: '.studio-stage-inner', extra: '#studio-rb', side: '.studio-side' };

const checkOne = (m, where, names) => {
  ok(m.bar.t >= m.nav.t && m.bar.b <= m.nav.b + 1 && m.bar.h > 0, where + ': the session bar sits inside AMV\'s top bar', [m.bar, m.nav]);
  ok(m.bar.l >= m.l.r, where + ': it starts after the logo, the page name and the bell', [m.bar.l, m.l.r]);
  ok(m.bar.r <= m.rr.l, where + ': it ends before the theme switch and the account', [m.bar.r, m.rr.l]);
  for (const n of names) ok(m.hits.some(h => h.n.includes(n) && h.hit), where + ': "' + n + '" is in it and a press lands on it', m.hits);
  ok(m.work && m.work.t <= m.nav.b + 2, where + ': the work starts right under the one bar', [m.work, m.nav.b]);
};

for (const [w, theme] of [[1440, 'dark'], [1100, 'light'], [820, 'dark']]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate((t) => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); _themeApply(t); }, theme);
  section('Coding at ' + w + 'px, ' + theme);
  await openCoding(page); await page.waitForTimeout(900);
  let m = await measure(page, CODING);
  checkOne(m, 'Coding', ['Preview', 'Code', 'Download', 'GitHub']);
  ok(await quiet(page) === true, 'Coding: the top bar says only "Coding" - no AMV name, no Library button, no badge', await quiet(page));
  await page.click('.dev-tx-b[data-tx="preview"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => document.getElementById('dev-shell').classList.contains('dev-tx-open')), 'Preview, pressed in the top bar, opens the project beside the conversation');
  if (w === 1440) if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/one-bar-coding.png' });

  section('Studio at ' + w + 'px, ' + theme);
  await openStudio(page); await page.waitForTimeout(900);
  m = await measure(page, STUDIO);
  checkOne(m, 'Studio', ['Preview', 'Code', 'Download', 'GitHub']);
  ok(await quiet(page) === true, 'Studio: the top bar says only "Studio" - no AMV name, no Library button, no badge', await quiet(page));
  ok(m.extra === 0, 'Studio: no second, empty bar above the design');
  ok(m.side.w <= 361, 'Studio: the conversation is a slim panel and the design takes the rest', m.side);
  if (w === 1440) if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/one-bar-studio.png' });
  await page.click('#ws-side .ws-nav-i[data-ws="library"]'); await page.waitForTimeout(900);
  ok(await page.evaluate(() => !document.querySelector('.studio-bar') || document.querySelector('.studio-bar').getBoundingClientRect().height === 0), 'Your designs, in the sidebar, leaves the design for the library');
  await page.click('#nav-back'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => S.tab === 'chat'), 'and the back arrow goes to the main chat');
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('On a phone, Studio shows one pane at a time');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
  await openStudio(page); await page.waitForTimeout(900);
  const st = () => page.evaluate(() => { const s = document.querySelector('.studio-stage'), box = document.querySelector('.st-box'), tabs = document.querySelector('.mob-tabs, #mtabs, .mnav, nav.mb') ; return { stage: s.getBoundingClientRect().height, box: Math.round(box.getBoundingClientRect().bottom), vh: innerHeight }; });
  let r = await st();
  ok(r.stage === 0, 'with the conversation shown, the design is not stacked under it', r);
  ok(await quiet(page) === true, 'and on a phone too: only "Studio", no Library button', await quiet(page));
  ok(r.box > r.vh - 160, 'the box you type in sits at the foot of the screen, not under the last message', r);
  await page.click('.mv-toggle [data-mv="out"]'); await page.waitForTimeout(500);
  r = await st();
  ok(r.stage > 400, 'Preview shows the design, large', r);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/one-bar-phone.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('coding-and-studio-have-one-bar') > 0) process.exitCode = 1;
done();

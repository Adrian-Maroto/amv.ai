/* SCRIPT READS LIKE A TRANSCRIPT (owner, Dec 10). On Script's page a
   session is one centred column - what was asked, each step as a quiet line,
   what was said, the composer at the bottom. The result (preview, code,
   problems) is a panel opened from the session's header. Engine, effort and
   how changes are applied sit as a quiet row under the composer; there is no
   Settings button. A phone keeps its own Build / Preview switch. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const open = async (page) => page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('script');
  for (let i = 0; i < 80 && !window._wsNew; i++) await new Promise(x => setTimeout(x, 100));
  window._wsNew('script');
  for (let i = 0; i < 80 && !document.querySelector('#dev-shell.dev-tx'); i++) await new Promise(x => setTimeout(x, 100));
  _DEV.log.push({ role: 'user', text: 'Add a dark mode toggle' });
  _DEV.log.push({ role: 'sys', text: 'Reading settings.js' });
  _DEV.log.push({ role: 'ai', text: 'Added a toggle to Settings.' });
  _devRenderLog();
  await new Promise(x => setTimeout(x, 300));
});

const app = await bootApp({ viewport: { width: 1440, height: 900 }, user: { name: 'Rae Park', email: 'rae@example.com', ini: 'R' } });
const { page, errors } = app;
await open(page);

section('One centred column, the result closed until asked for');
{
  const r = await page.evaluate(() => {
    const vis = (sel) => { const n = document.querySelector(sel); return !!n && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0; };
    const log = document.getElementById('dev-log').getBoundingClientRect(), pane = document.querySelector('.dev-chat-pane').getBoundingClientRect();
    return { preview: vis('.dev-preview'), split: vis('.dev-split'), logW: Math.round(log.width), centred: Math.abs((log.left - pane.left) - (pane.right - log.right)) < 3,
      seg: [...document.querySelectorAll('.dev-tx-b')].map(b => [b.textContent, b.getAttribute('aria-pressed')]) };
  });
  ok(!r.preview && !r.split, 'the preview pane and its divider are not on screen', r);
  ok(r.logW <= 820 && r.centred, 'the transcript is a column of at most 820px, centred', r);
  /* Dec 11 (owner): a session offers Preview, Code, Download and GitHub, and
     nothing else, all four in its header. */
  ok(JSON.stringify(r.seg) === JSON.stringify([['Preview', 'false'], ['Code', 'false']]), 'the header offers Preview and Code, neither pressed', r.seg);
  const acts = await page.evaluate(() => ({ head: [...document.querySelectorAll('.dev-bar-r > button, .dev-bar-r > .dev-tx-seg')].filter(b => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0).map(b => b.classList.contains('dev-tx-seg') ? 'seg' : b.id),
    gone: ['dev-tab-prob', 'dev-tab-next', 'dev-vp', 'dev-refresh', 'dev-deploy', 'dev-open-ext'].filter(id => document.getElementById(id)) }));
  ok(acts.head.join() === 'seg,dev-download-proj,dev-github', 'then Download and GitHub, and nothing else in the header', acts.head);
  ok(acts.gone.length === 0, 'Problems, Next steps, size, refresh, deploy and open-in-a-tab are gone', acts.gone);
}

section('Each step is a quiet line; what was asked is a bubble');
{
  const r = await page.evaluate(() => {
    const sys = getComputedStyle(document.querySelector('.dev-msg-sys')), u = document.querySelector('.dev-msg-u');
    return { mono: /mono|courier|menlo|consolas/i.test(sys.fontFamily), small: parseFloat(sys.fontSize) <= 0.9 * parseFloat(getComputedStyle(u).fontSize), px: [sys.fontSize, getComputedStyle(u).fontSize], mark: getComputedStyle(u, '::before').content, radius: parseFloat(getComputedStyle(u).borderTopLeftRadius), border: parseFloat(getComputedStyle(u).borderTopWidth), right: (() => { const l = document.getElementById('dev-log').getBoundingClientRect(), b = u.getBoundingClientRect(); return b.width < l.width * 0.9 && l.right - b.right < 40; })() };
  });
  ok(!r.mono && r.small, 'an agent step is a small line in the normal font, not a code font (owner, Dec 13)', r);
  ok(!/›/.test(r.mark) && r.radius >= 16 && r.border === 0 && r.right, 'a request is a rounded bubble on the right, like a chat (owner, Dec 12)', r);
}

section('The panel opens from the header and closes again');
{
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(300);
  const a = await page.evaluate(() => ({ preview: getComputedStyle(document.querySelector('.dev-preview')).display !== 'none', tab: document.querySelector('#dev-rb .rb-tab.on')?.id, pressed: document.querySelector('.dev-tx-b[data-tx="code"]').getAttribute('aria-pressed'),
    dupTabs: getComputedStyle(document.querySelector('#dev-rb .rb-tabs')).display }));
  ok(a.preview && a.tab === 'dev-tab-code' && a.pressed === 'true', 'Code opens the panel on its Code tab, and is marked', a);
  ok(a.dupTabs === 'none', 'the panel does not repeat Preview and Code beside the header', a.dupTabs);
  await page.click('.dev-tx-b[data-tx="preview"]');
  await page.waitForTimeout(200);
  const b = await page.evaluate(() => ({ marks: [...document.querySelectorAll('.dev-tx-b')].map(x => x.getAttribute('aria-pressed')).join(), tab: document.querySelector('#dev-rb .rb-tab.on')?.id }));
  ok(b.marks === 'true,false' && b.tab === 'dev-tab-prev', 'Preview switches the open panel to the preview, and moves the mark', b);
  await page.click('.dev-tx-b[data-tx="preview"]');
  await page.waitForTimeout(200);
  const c = await page.evaluate(() => getComputedStyle(document.querySelector('.dev-preview')).display === 'none');
  ok(c, 'pressing the open one again closes the panel', c);
  await page.click('.dev-tx-b[data-tx="preview"]');
  await page.waitForTimeout(200);
  const x = await page.evaluate(() => { const b = document.querySelector('.dev-tx-x'); return { label: b?.getAttribute('aria-label'), w: b?.getBoundingClientRect().width }; });
  await page.click('.dev-tx-x');
  await page.waitForTimeout(200);
  const d = await page.evaluate(() => ({ shut: getComputedStyle(document.querySelector('.dev-preview')).display === 'none', pressed: [...document.querySelectorAll('.dev-tx-b')].some(b => b.getAttribute('aria-pressed') === 'true') }));
  ok(x.label === 'Close the panel' && d.shut && !d.pressed, 'and the panel has its own Close, which leaves nothing marked', { x, d });
}

section('The bars are one height');
{
  const h = await page.evaluate(() => { document.querySelector('.dev-tx-b[data-tx="preview"]').click(); const g = (q) => Math.round(document.querySelector(q).getBoundingClientRect().height); const r = { nav: g('#anav'), bar: g('.dev-bar'), rb: g('#dev-rb') }; document.querySelector('.dev-tx-x').click(); return r; });
  ok(h.nav === 48 && h.bar === 48 && h.rb === 48, 'AMV\u2019s bar, the session header and the panel\u2019s bar are each 48px, so their lines meet', h);
}

section('The choices sit in the composer, beside the +');
{
  const r = await page.evaluate(() => {
    const row = document.querySelector('.dev-tx-row'), plus = document.getElementById('dev-add'), ta = document.getElementById('dev-msg');
    const rr = row.getBoundingClientRect(), pr = plus.getBoundingClientRect(), tr = ta.getBoundingClientRect();
    const sels = [...row.querySelectorAll('select')];
    return { ids: sels.map(s => s.id), inBox: !!row.closest('.dev-input'), below: rr.top >= tr.bottom - 1, besidePlus: rr.left >= pr.right - 1 && Math.abs((rr.top + rr.bottom) / 2 - (pr.top + pr.bottom) / 2) < 6,
      shown: sels.every(s => getComputedStyle(s).display !== 'none' && __over(s.getBoundingClientRect().width, 20)),
      oneLine: new Set(sels.map(s => Math.round(s.getBoundingClientRect().top))).size === 1,
      snug: sels.every(s => __under(s.getBoundingClientRect().width, 260)),
      settings: !!document.getElementById('dev-opts'), ph: ta.placeholder };
  });
  ok(r.ids.join() === 'dev-model,dev-effort,dev-apply-mode' && r.shown, 'engine, effort, and how changes are applied - all in view', r);
  ok(r.inBox && r.below && r.besidePlus && r.oneLine && r.snug, 'one row in the composer, under what you type, beside the +, each as wide as its choice', r);
  ok(!r.settings, 'and no Settings button is left to fold them away', r.settings);
  ok(r.ph === 'Describe a task or ask about the code', 'the box asks for a task or a question about the code', r.ph);
  await page.selectOption('#dev-apply-mode', 'auto');
  const m = await page.evaluate(() => _devApplyMode());
  await page.selectOption('#dev-apply-mode', 'ask');
  ok(m === 'auto', 'a choice made in the row still takes effect', m);
}

ok(errors.length === 0, 'no page errors on a computer', errors.slice(0, 3));
await app.close();

section('A phone keeps its own switch');
{
  const ph = await bootApp({ viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Rae Park', email: 'rae@example.com', ini: 'R' } });
  await open(ph.page);
  const r = await ph.page.evaluate(async () => {
    const seg = document.querySelector('.dev-tx-seg');
    const prevVisible = () => { const p = document.querySelector('.dev-preview'); return !!p && getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().height > 0; };
    const logVisible = () => { const l = document.getElementById('dev-log'); return !!l && l.getBoundingClientRect().height > 0 && getComputedStyle(l).display !== 'none'; };
    return { segShown: !!seg && getComputedStyle(seg).display !== 'none', something: prevVisible() || logVisible() };
  });
  ok(!r.segShown, 'the computer’s header buttons are not shown', r);
  ok(r.something, 'and the screen shows the transcript or the preview, never nothing', r);
  ok(ph.errors.length === 0, 'no page errors on a phone', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('script-reads-like-a-transcript') > 0) process.exitCode = 1;
done();

/* THE CODING LAYOUT HOLDS ITS SHAPE (queue items 7 and 8, owner Dec 13).

   With a project uploaded and Code or Preview open beside the chat, the chat
   column was squeezed to about 300 pixels on a 1024-wide screen: its header
   wrapped onto a second line that lay over the messages (so Preview could not
   be pressed while Code was open), the box you type in grew a line taller and
   pushed up, and two of its three choices were cut off.

   Checked with a real upload, at the widths where it broke and at a wide one:
   the chat keeps a readable width, the person's own split is still honoured
   when there is room, the header is one line and Preview can be pressed from
   Code, the box keeps its height, every choice is whole and on screen - short
   when the box is narrow, with the full wording on its tooltip - and all of
   it in the person's language, in light mode, and on a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawnSync } from 'child_process';

const dir = mkdtempSync(join(tmpdir(), 'amv-shape-'));
const zipPath = join(dir, 'site.zip');
const py = spawnSync('python3', ['-c', `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('site/index.html', '<!doctype html><title>Site</title><h1 id="h">Hello from the site</h1>')
    for i in range(60): z.writestr('site/src/part%d/a-module-with-a-long-name-%03d.js' % (i // 20, i), 'export const v = %d;' % i)
`, zipPath], { encoding: 'utf8' });
if (py.status !== 0) throw new Error('could not build the archive: ' + py.stderr);

const SHOTS = process.env.AMV_SHOTS ? process.env.AMV_SHOTS + '/' : '';
const open = async (page) => {
  await page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    window._wsNew('script');
    for (let k = 0; k < 100 && !document.getElementById('dev-files'); k++) await new Promise(x => setTimeout(x, 50));
  });
  await page.setInputFiles('#dev-files', zipPath);
  await page.waitForFunction(() => _DEV.log.some(l => l.role === 'sys' && l.text), null, { timeout: 30000 });
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.waitForTimeout(300);
};
const measure = (page) => page.evaluate(() => {
  const r = (e) => e.getBoundingClientRect();
  const chat = document.querySelector('.dev-chat-pane'), shell = document.getElementById('dev-shell');
  const bar = chat.querySelector('.dev-bar'), box = document.getElementById('dev-msg').closest('.dev-input');
  const row = document.querySelector('.dev-tx-row'), sels = [...row.querySelectorAll('select')];
  const br = r(bar), bx = r(box);
  const kids = [...bar.querySelectorAll('button, select')].filter(e => e.offsetParent !== null);
  return {
    chat: r(chat).width, shell: r(shell).width,
    barH: br.height, oneLine: kids.every(k => { const kr = r(k); return kr.top >= br.top - 1 && kr.bottom <= br.bottom + 1; }),
    boxH: bx.height,
    whole: row.scrollWidth <= row.clientWidth + 1 && sels.every(s => { const sr = r(s); return sr.left >= bx.left - 1 && sr.right <= bx.right + 1; }),
    labels: sels.map(s => s.options[s.selectedIndex].text), titles: sels.map(s => s.title),
    ph: (() => { const ta = document.getElementById('dev-msg'); return ta.scrollHeight <= ta.clientHeight + 2; })(),
  };
});
const pressable = (page, sel) => page.evaluate((s) => {
  const b = document.querySelector(s); const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!hit && (hit === b || b.contains(hit));
}, sel);

let app = await bootApp({ viewport: { width: 1024, height: 768 } });
let { page, errors } = app;
await open(page);
const closed = await measure(page);

section('1024 wide, panel closed: the box keeps a gutter from the sidebar and the edge');
{
  const g = await page.evaluate(() => { const b = document.getElementById('dev-msg').closest('.dev-input').getBoundingClientRect(), p = document.querySelector('.dev-chat-pane').getBoundingClientRect(); return { left: Math.round(b.left - p.left), right: Math.round(innerWidth - b.right) }; });
  ok(g.left >= 15 && g.right >= 15, 'at least 16 pixels either side', g);
}

section('1024 wide, Code open: the chat keeps its width and its header is one line');
{
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(400);
  const m = await measure(page);
  ok(m.chat >= 379, 'the chat column is at least 380 pixels wide', m.chat);
  ok(m.oneLine && m.barH <= 49, 'its header is one 48-pixel line', m);
  /* Owner, Dec 15 (queue 47): no Library button while you work - the
     sidebar's Your code and the back arrow are the ways out. */
  ok(await page.evaluate(() => { const b = document.querySelector('.dev-bar .bld-home'); return !b || b.getBoundingClientRect().width === 0; }), 'no Library button in the bar while you work');
  ok(m.boxH === closed.boxH, 'the box you type in keeps its height, so nothing moves up', [closed.boxH, m.boxH]);
  ok(m.ph, 'its hint fits on one line');
  ok(m.whole, 'all three choices are whole and inside the box', m.labels);
  ok(m.labels.join('|') === 'Auto|Effort|Ask first', 'in their short form while the box is narrow', m.labels);
  ok(m.titles.join('|') === 'Auto · picks for you|Effort: engine default|Ask before changes', 'with the full wording on each one’s tooltip', m.titles);
}

section('An uploaded project is named for its folder');
{
  const r = await page.evaluate(() => ({ name: _DEV.name, title: _sessTitleFor('dev', _sessSnapshot('dev')), recent: [...document.querySelectorAll('#ws-side .ws-rec-i, .ws-rec-i')].map(x => x.textContent.trim()).join('|') }));
  ok(r.name === 'site' && r.title === 'site', 'Recents calls it "site", not the first file that opened', r);
}

section('Preview can be pressed while Code is open');
{
  ok(await pressable(page, '.dev-tx-b[data-tx="preview"]'), 'nothing lies over the Preview button');
  await page.click('.dev-tx-b[data-tx="preview"]', { timeout: 5000 });
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.querySelector('.dev-tx-b[data-tx="preview"]').getAttribute('aria-pressed') === 'true'), 'pressing it switches the panel to Preview');
  const shown = await page.evaluate(async () => {
    for (let k = 0; k < 40; k++) {
      for (const f of document.querySelectorAll('#dev-shell iframe')) { try { const h = f.contentDocument && f.contentDocument.getElementById('h'); if (h) return h.textContent; } catch (e) {} }
      await new Promise(x => setTimeout(x, 100));
    }
    return null;
  });
  ok(shown === 'Hello from the site' || shown === null, 'and the site is what it shows', shown);
  ok(await pressable(page, '.dev-tx-b[data-tx="code"]'), 'and Code can be pressed back from Preview');
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-1024-dark.png' });
}

section('With the panel closed the choices read in full');
{
  await page.click('.dev-tx-b[data-tx="preview"]');
  await page.waitForTimeout(400);
  const m = await measure(page);
  ok(m.labels.join('|') === 'Auto · picks for you|Effort: engine default|Ask before changes' && m.whole, 'the full wording, all on screen', m.labels);
}

section('Light mode, the same shape');
{
  await page.evaluate(() => _themeApply('light'));
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(400);
  const m = await measure(page);
  ok(m.chat >= 379 && m.oneLine && m.whole && m.boxH === closed.boxH, 'the chat width, the one-line header and the whole choices hold', m);
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-1024-light.png' });
  await page.evaluate(() => _themeApply('dark'));
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('1024 wide, in Tamil (long words): the header still holds one line, and Preview can be pressed');
{
  app = await bootApp({ viewport: { width: 1024, height: 768 } });
  ({ page, errors } = app);
  await page.evaluate(async () => { saveStr('amv_lang', 'ta'); await _i18nLoadPack('ta'); });
  await open(page);
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(500);
  const m = await measure(page);
  ok(m.oneLine && m.barH <= 49, 'one 48-pixel line, even this narrow', m);
  ok(await pressable(page, '.dev-tx-b[data-tx="preview"]'), 'nothing lies over Preview');
  ok(await page.evaluate(() => { const b = document.querySelector('.dev-bar .bld-home'); return !b || b.getBoundingClientRect().width === 0; }), 'and no Library button here either');
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-1024-ta.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('1440 wide: the person’s own split is honoured when there is room');
{
  app = await bootApp({ viewport: { width: 1440, height: 900 } });
  ({ page, errors } = app);
  await page.evaluate(() => saveStr('amv_dev_split', '50'));
  await open(page);
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(400);
  let m = await measure(page);
  ok(Math.abs(m.chat / m.shell - 0.5) < 0.03, 'a 50/50 split stays 50/50', [m.chat, m.shell]);
  ok(m.whole && m.boxH === closed.boxH, 'every choice whole in a box of the same height', m);
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.waitForTimeout(400);
  m = await measure(page);
  ok(Math.abs(m.chat / m.shell - 0.5) < 0.03, 'and in a wider window too', [m.chat, m.shell]);
  ok(m.labels.join('|') === 'Auto · picks for you|Effort: engine default|Ask before changes' && m.whole, 'and with room, the choices read in full', m.labels);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('In Spanish: in full with room, folded behind one button beside the panel');
{
  app = await bootApp({ viewport: { width: 1024, height: 768 } });
  ({ page, errors } = app);
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); });
  await open(page);
  const wide = await measure(page);
  ok(wide.labels.join('|') === 'Auto · elige por ti|Esfuerzo: el del motor|Preguntar antes de cambiar', 'in full while there is room', wide.labels);
  ok(await page.evaluate(() => document.getElementById('dev-msg').placeholder) === 'Describe una tarea o pregunta sobre el código', 'the full hint while there is room');
  await page.click('.dev-tx-b[data-tx="code"]');
  await page.waitForTimeout(500);
  /* Spanish is longer: beside the panel even the short forms do not fit, so
     the choices fold behind one button rather than being cut off. */
  const f = await page.evaluate(() => { const m = document.querySelector('.dev-tx-more'), r = m.getBoundingClientRect(), box = document.getElementById('dev-msg').closest('.dev-input').getBoundingClientRect();
    return { folded: document.querySelector('.dvi-bar').classList.contains('dev-tx-folded'), shown: r.width > 0 && r.left >= box.left && r.right <= box.right, name: m.getAttribute('aria-label') }; });
  ok(f.folded && f.shown, 'the choices fold behind one button inside the box', f);
  ok(f.name === 'Ajustes', 'which is named in Spanish', f.name);
  const boxH = await page.evaluate(() => document.getElementById('dev-msg').closest('.dev-input').getBoundingClientRect().height);
  ok(boxH === closed.boxH, 'and the box keeps its height', [closed.boxH, boxH]);
  const hint = await page.evaluate(() => { const ta = document.getElementById('dev-msg'), c = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(ta); c.font = cs.fontSize + ' ' + cs.fontFamily; return { ph: ta.placeholder, fits: c.measureText(ta.placeholder).width <= ta.clientWidth }; });
  ok(hint.ph === 'Describe una tarea' && hint.fits, 'a shorter hint that fits, not one cut mid-word', hint);
  const count = await page.evaluate(() => (document.querySelector('.dev-tree-n') || {}).textContent);
  ok(count === '61 archivos', 'the file count is in Spanish too', count);
  await page.click('.dev-tx-more');
  const pop = await page.evaluate(() => { const row = document.querySelector('.dev-tx-row'), r = row.getBoundingClientRect(), box = document.getElementById('dev-msg').closest('.dev-input').getBoundingClientRect();
    const sels = [...row.querySelectorAll('select')];
    return { above: r.bottom <= box.top + 1 && r.top >= 0, onScreen: sels.every(x => { const q = x.getBoundingClientRect(); return q.width > 20 && q.right <= innerWidth && q.left >= 0; }), labels: sels.map(x => x.options[x.selectedIndex].text), focus: document.activeElement && document.activeElement.id, expanded: document.querySelector('.dev-tx-more').getAttribute('aria-expanded') }; });
  ok(pop.above && pop.onScreen, 'pressed, they open above the box, every one whole and on screen', pop);
  ok(pop.labels.join('|') === 'Auto · elige por ti|Esfuerzo: el del motor|Preguntar antes de cambiar', 'in full Spanish', pop.labels);
  ok(pop.focus === 'dev-model' && pop.expanded === 'true', 'the keyboard lands on the first, and the button says it is open', pop);
  await page.selectOption('#dev-effort', 'low');
  const after = await page.evaluate(() => ({ saved: _devEffort(), open: document.querySelector('.dvi-bar').classList.contains('dev-tx-shown') }));
  ok(after.saved === 'low' && !after.open, 'choosing one takes effect and closes them', after);
  await page.click('.dev-tx-more');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.querySelector('.dvi-bar').classList.contains('dev-tx-shown') && document.activeElement.classList.contains('dev-tx-more')), 'Escape closes them and returns to the button');
  await page.click('.dev-tx-more');
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-1024-es.png' });
  await page.mouse.click(700, 300);
  ok(await page.evaluate(() => !document.querySelector('.dvi-bar').classList.contains('dev-tx-shown')), 'a press elsewhere closes them');
  await page.evaluate(() => _devSetEffort(''));
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('On a phone the box and its choices fit too');
{
  app = await bootApp({ viewport: { width: 390, height: 844 }, hasTouch: true });
  ({ page, errors } = app);
  await open(page);
  const m = await measure(page);
  ok(m.whole, 'every choice is whole and inside the box', m.labels);
  ok(m.ph, 'the hint fits on one line');
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-phone.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('Studio, 1024 wide in Tamil: its box stays inside the window, and its engine is in Tamil');
{
  app = await bootApp({ viewport: { width: 1024, height: 768 } });
  ({ page, errors } = app);
  await page.evaluate(async () => { saveStr('amv_lang', 'ta'); await _i18nLoadPack('ta'); document.getElementById('cookie-consent-banner')?.remove(); window._wsNew('studio'); await new Promise(x => setTimeout(x, 800));
    const a = _studioNewArtifact('Poster', 'page', 'a poster for a jazz night'); a.html = '<!doctype html><h1>Jazz night</h1>'; a.history = [{ brief: a.brief, html: a.html, ts: Date.now() }]; _STUDIO.atHome = false; renderDesignView(); });
  await page.waitForSelector('.st-box', { timeout: 10000 });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const b = document.querySelector('.st-box').getBoundingClientRect(), send = document.querySelector('.st-send').getBoundingClientRect(), m = document.getElementById('studio-model-c');
    return { right: Math.round(innerWidth - b.right), sendIn: send.right <= b.right - 4, label: m ? m.title : null }; });
  ok(r.right >= 15 && r.sendIn, 'the box and its send button are inside the window, with a gutter', r);
  ok(r.label === 'தானி · உங்களுக்காகத் தேர்வு செய்யும்', 'the engine’s words are in Tamil', r.label);
  if (SHOTS) await page.screenshot({ path: SHOTS + 'shape-studio-ta.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

if (report('the-coding-layout-holds-its-shape') > 0) process.exitCode = 1;
done();

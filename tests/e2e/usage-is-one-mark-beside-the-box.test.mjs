/* USAGE IS ONE MARK BESIDE THE BOX (queue item 30, owner Dec 15: "a very,
   very small button next to the chat - when you click on it you see how much
   usage you have, and when it resets").

   Checked with the server's usage numbers in place of the network: a ring
   beside the box in chat, Coding and Studio, drawn plain with no box,
   filled by the window nearest its limit; pressed, a panel lists each
   window the server counts with its share and when it resets, closes on
   Escape and a press elsewhere, and leads to the Usage screen. With no
   account there is no mark - nothing to read is shown as nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const H = 36e5;
const stub = () => {
  const now = Date.now();
  window.__usageCalls = 0;
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
  AMV_API.usage = async () => { window.__usageCalls++; return { plan: 'pro',
    window5h: { used: 42, limit: 50, resetAt: now + 2 * 36e5 }, day: { used: 30, limit: 100, resetAt: now + 9 * 36e5 },
    month: { used: 200, limit: 1000, resetAt: now + 12 * 864e5 } }; };
};
const marks = (page) => page.evaluate(() => [...document.querySelectorAll('.usage-mark')].filter(b => b.offsetParent).map(b => {
  const cs = getComputedStyle(b), arc = b.querySelector('.usage-arc');
  return { near: b.classList.contains('near'), bg: cs.backgroundColor, border: cs.borderTopWidth, dash: arc && arc.getAttribute('stroke-dasharray'), label: b.getAttribute('aria-label'), next: (b.nextElementSibling || {}).id || (b.nextElementSibling || {}).className };
}));

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(stub);
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); return _lazyLoad('usage-mark.js', () => !!window._usageMarkOn); });
await page.waitForFunction(() => document.querySelector('.usage-mark .usage-arc') && document.querySelector('.usage-mark').classList.contains('near'), null, { timeout: 8000 });

section('Chat: a ring beside the box, filled by the window nearest its limit');
{
  const m = await marks(page);
  ok(m.length === 1 && m[0].next === 'voice-btn', 'one ring, beside the microphone', m);
  ok((m[0].bg === 'rgba(0, 0, 0, 0)' || m[0].bg === 'transparent') && m[0].border === '0px', 'drawn plain, no box', m[0]);
  ok(/^42\.2\d /.test(m[0].dash) && m[0].near && /84%/.test(m[0].label), '84% of the five hours: the ring is 84% round, and says it is nearly full', m[0]);
}

section('Pressed: every window, how far along, and when it resets');
{
  await page.click('.usage-mark');
  await page.waitForSelector('.usage-pop-row', { timeout: 5000 });
  const p = await page.evaluate(() => { const pop = document.querySelector('.usage-pop'), r = pop.getBoundingClientRect(), b = document.querySelector('.usage-mark').getBoundingClientRect();
    return { rows: [...pop.querySelectorAll('.usage-pop-row')].map(x => x.querySelector('.usage-pop-top').textContent), plan: pop.querySelector('.usage-pop-plan').textContent,
      expanded: document.querySelector('.usage-mark').getAttribute('aria-expanded'), above: r.bottom <= b.top + 1, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0,
      meters: [...pop.querySelectorAll('[role="meter"]')].map(x => x.getAttribute('aria-valuenow')) }; });
  ok(p.rows.length === 3 && /^5-hour window/.test(p.rows[0]) && /^Today/.test(p.rows[1]) && /^This month/.test(p.rows[2]), 'the five hours, today and the month', p.rows);
  ok(p.meters.join() === '84,30,20', 'each with its share', p.meters);
  ok(/Starts over in 2 hours/.test(p.rows[0]) && /Starts over in 9 hours/.test(p.rows[1]) && /Resets \w{3}, \w{3} \d+/.test(p.rows[2]), 'and when each resets: a time from now, then a date', p.rows);
  ok(p.plan === 'Pro' && p.expanded === 'true' && p.above && p.inside, 'the plan named; open above the ring, on screen', p);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.querySelector('.usage-pop') && document.activeElement.classList.contains('usage-mark')), 'Escape closes it and returns to the ring');
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  await page.mouse.click(700, 200);
  ok(await page.evaluate(() => !document.querySelector('.usage-pop')), 'a press elsewhere closes it');
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  await page.click('.usage-pop-all');
  ok(await page.evaluate(() => S.tab) === 'usage', 'See all usage opens the Usage screen');
  await page.evaluate(() => setTab('chat'));
}

section('Coding and Studio have it too, beside Send');
{
  await page.evaluate(async () => { window._wsNew('script'); for (let k = 0; k < 100 && !document.getElementById('dev-send'); k++) await new Promise(x => setTimeout(x, 50)); });
  await page.waitForTimeout(400);
  const c = await marks(page);
  ok(c.some(x => x.next === 'dev-send' && /84%/.test(x.label)), 'Coding: beside Send', c);
  /* It used to fall onto a line of its own under the plus: the row had a place for four things, and it was the fifth (Dec 24). */
  const mid = await page.evaluate(() => ['.usage-mark', '#dev-add', '#dev-model', '#dev-send'].map(q => { const e = [...document.querySelectorAll('.dvi-bar ' + q)].find(x => x.offsetWidth); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  ok(mid.every(y => y !== null && Math.abs(y - mid[0]) <= 2), 'on one line with the plus, the engine and the arrow', mid);
  await page.evaluate(async () => { window._wsNew('studio'); await new Promise(x => setTimeout(x, 800)); });
  const s0 = await marks(page);
  ok(s0.some(x => /dsn-go/.test(x.next) && /84%/.test(x.label)), 'Studio, a new design: beside Send', s0);
  await page.evaluate(async () => { const a = _studioNewArtifact('Poster', 'page', 'a poster'); a.html = '<h1>x</h1>'; a.history = [{ brief: 'a poster', html: a.html, ts: Date.now() }]; _STUDIO.atHome = false; renderDesignView(); });
  await page.waitForSelector('.st-send', { timeout: 8000 });
  await page.waitForTimeout(300);
  const s = await marks(page);
  ok(s.some(x => /st-send|studio-refine-go/.test(x.next) && /84%/.test(x.label)), 'Studio, in a design: beside Send', s);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/usage-mark-studio.png' });
}

/* THE RING PUSHED SEND OUT OF THE BOX (Dec 24). Beside an open preview the row
   under Studio's box was wider than the box: its round buttons were pressed
   into ovals 20 pixels wide, and when the ring arrived Send stuck out over the
   edge and was cut off by the preview. Measured with a mouse, in a language
   whose words are longer, right to left, and on a phone's width. */
const row = () => page.evaluate(() => {
  const R = (e) => e.getBoundingClientRect(), box = R(document.querySelector('.st-box')), sel = document.getElementById('studio-model-c'), o = sel.options[sel.selectedIndex];
  const kids = [...document.querySelectorAll('.st-box-row > *')].filter(e => e.offsetWidth).map(e => ({ is: e.id || e.className, b: R(e), button: e.tagName === 'BUTTON' }));
  const cs = getComputedStyle(sel), pen = document.createElement('canvas').getContext('2d'); pen.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  const line = [...kids].sort((p, q) => p.b.left - q.b.left);
  return { out: kids.filter(k => k.b.left < box.left + 4 || k.b.right > box.right - 4).map(k => k.is), oval: kids.filter(k => k.button && Math.abs(k.b.width - k.b.height) > 1).map(k => k.is),
    over: line.filter((k, i) => i && k.b.left < line[i - 1].b.right - .5).map(k => k.is), small: Math.min(...kids.filter(k => k.button).map(k => k.b.height)),
    ring: kids.some(k => /usage-mark/.test(k.is)), n: kids.length, says: o.text, title: sel.title, list: [...sel.options].map(x => x.text),
    whole: pen.measureText(o.text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) <= sel.offsetWidth + .5, box: Math.round(box.width) };
});
const fine = (r) => !r.out.length && !r.oval.length && !r.over.length && r.ring && r.n === 7 && r.whole;
section('A new design on a phone: both menus can be read, and nothing lies over anything');
{
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.evaluate(async () => { window._wsNew('studio'); for (let k = 0; k < 100 && !document.querySelector('.dsn-compose-row .usage-mark'); k++) await new Promise(x => setTimeout(x, 50)); });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const box = document.querySelector('.dsn-compose').getBoundingClientRect(), all = [...document.querySelectorAll('.dsn-compose-row :is(button,select)')].filter(e => e.offsetWidth).map(e => ({ is: e.id || e.className, b: e.getBoundingClientRect() }));
      const over = []; all.forEach((x, i) => all.slice(i + 1).forEach(y => { if (x.b.left < y.b.right - 1 && y.b.left < x.b.right - 1 && x.b.top < y.b.bottom - 1 && y.b.top < x.b.bottom - 1) over.push(x.is + ' and ' + y.is); }));
      return { n: all.length, over, out: all.filter(x => x.b.left < box.left || x.b.right > box.right).map(x => x.is), menus: all.filter(x => /^(studio-model|dsn-kind)$/.test(x.is)).map(x => Math.round(x.b.width)) };
    });
    ok(r.n === 6 && !r.over.length && !r.out.length && r.menus.length === 2 && r.menus.every(m => m >= (w === 390 ? 90 : 60)), 'six controls inside the box at ' + w + ' pixels', r);
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.evaluate(async () => { const a = _studioNewArtifact('Poster', 'page', 'a poster'); a.html = '<h1>x</h1>'; a.history = [{ brief: 'a poster', html: a.html, ts: Date.now() }]; _STUDIO.atHome = false; renderDesignView(); });
  await page.waitForSelector('.st-send', { timeout: 8000 }); await page.waitForTimeout(300);
}

section('In a design, beside its preview, everything in that row is whole');
{
  await page.evaluate(() => { if (!document.querySelector('.studio-canvas.st-open')) document.querySelector('.st-seg [data-tx="preview"]').click(); });
  await page.waitForFunction(() => document.querySelector('.studio-canvas.st-open') && document.querySelector('.st-box').offsetWidth < 420 && document.getElementById('studio-model-c').selectedOptions[0].text === 'Auto', null, { timeout: 8000 }).catch(() => {});
  let r = await row();
  ok(fine(r) && r.box < 420, 'seven controls inside the box, the round ones round, none over another', r);
  ok(r.says === 'Auto' && r.title === 'Auto · picks for you', 'the engine says its name alone, and the whole of it on its tooltip', [r.says, r.title]);
  /* Whatever else may ask for room in it one day, a round button is not what gives way. */
  const tight = await page.evaluate(() => { const s = document.getElementById('studio-model-c'), was = s.style.cssText; s.style.setProperty('min-width', '400px', 'important'); const r = [...document.querySelectorAll('.st-box-row > button')].filter(b => b.offsetWidth && getComputedStyle(b).borderRadius === '50%').map(b => [b.offsetWidth, b.offsetHeight]); s.style.cssText = was; return r; });
  ok(tight.length >= 3 && tight.every(([w, h]) => w === h), 'and a round button does not give way to something that asks for more', tight);
  await page.evaluate(() => document.getElementById('studio-model-c').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  const open = await row();
  ok(open.list.length > 3 && open.list.every(t => / · /.test(t)), 'its list says every engine in full: what it is for, or the plan it needs', open.list);
  await page.evaluate(() => document.getElementById('studio-model-c').dispatchEvent(new FocusEvent('blur')));
  ok((await row()).says === 'Auto', 'and closed, the name alone again');
  for (const [lang, name, title] of [['ta', 'தானி', 'தானி · உங்களுக்காகத் தேர்வு செய்யும்'], ['ar', 'تلقائي', 'تلقائي · يختار لك']]) {
    await page.evaluate(async (l) => { await _i18nLoadPack(l); _setLanguage(l); }, lang);
    await page.waitForFunction((n) => { const s = document.getElementById('studio-model-c'); return s && s.selectedOptions[0].text === n && document.querySelector('.st-box-row .usage-mark'); }, name, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(150); r = await row();
    ok(fine(r) && r.says === name && r.title === title, 'the same in ' + lang + ', its name whole and in that language', r);
  }
  ok(await page.evaluate(() => document.querySelector('.st-send').getBoundingClientRect().right < document.querySelector('.st-plus').getBoundingClientRect().left), 'and in Arabic Send is at the other end');
  await page.evaluate(() => _setLanguage('en'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => { const b = document.querySelector('.st-box'); return b && b.offsetWidth && b.offsetWidth < 380 && document.querySelector('.st-box-row .usage-mark'); }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(200); r = await row();
  ok(fine(r) && r.small >= 44, 'at a phone’s width too, each big enough for a finger', r);
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.evaluate(() => { const b = document.querySelector('.st-seg [data-tx="preview"]'); if (document.querySelector('.studio-canvas.st-open')) b.click(); });
  await page.waitForFunction(() => { const s = document.getElementById('studio-model-c'); return s && s.offsetWidth && / · /.test(s.selectedOptions[0].text); }, null, { timeout: 8000 }).catch(() => {});
  r = await row();
  ok(fine(r) && r.box > 600 && r.says === 'Auto · picks for you', 'with the preview closed there is room, and the engine says it all', r);
}

section('Light mode, and Spanish');
{
  await page.evaluate(async () => { setTab('chat'); _themeApply('light'); saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); _applyDir(); });
  await page.waitForTimeout(400);
  await page.click('.usage-mark'); await page.waitForSelector('.usage-pop-row');
  const t = await page.evaluate(() => ({ h: document.querySelector('.usage-pop-h span').textContent, all: document.querySelector('.usage-pop-all').textContent, row: document.querySelector('.usage-pop-top span').textContent, reset: document.querySelector('.usage-pop-reset').textContent }));
  ok(t.h === 'Uso del plan' && t.all === 'Ver todo el uso' && t.row === 'Ventana de 5 horas', 'in Spanish', t);
  ok(t.reset === 'Vuelve a empezar dentro de 2 horas', 'when it resets too, in Spanish', t.reset);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/usage-mark-light-es.png' });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { _themeApply('dark'); saveStr('amv_lang', 'en'); _applyDir(); });
}

section('With no account, no mark');
{
  await page.evaluate(() => { try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => false }); } catch (e) {} renderChatMsgs(); document.body.appendChild(document.createElement('i')); });
  /* Taken away at the next look around, which an engine without an idle callback has later. */
  await page.waitForFunction(() => !document.querySelector('.usage-mark'), null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(300);
  ok((await marks(page)).length === 0, 'nothing to read is shown as nothing');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('usage-is-one-mark-beside-the-box') > 0) process.exitCode = 1;
done();

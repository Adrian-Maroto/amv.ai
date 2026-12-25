/* SEE MORE IS A PAGE OF ITS OWN (owner, Dec 23, queue 61).

   "I see ten, I press see more, I get a new tab, then I just keep on scrolling and I see various
   different jobs, kind of all together, not, no titles, none of that, and then I go out of that, and
   then I scroll down to, for example, money, then I press see more."

   So: one long list on a page of its own, no country as a title, where a service is from in brackets
   behind its name and the countries mixed; sixty more each time the end comes near; and the way back
   to the very spot, whichever Back is pressed. */
import { offerOnPage, deploymentEnv } from '../lib/offer.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { wholeSite } from '../lib/whole-site.mjs';
import { LIST, MORE, LANDS, connections, inCountry, showConnections, boxes } from '../lib/connections.mjs';

const app = await connections(), { page, errors } = app;
await inCountry(page, 'ES'); await offerOnPage(page, '*', true); await showConnections(page);
const at = () => page.evaluate(() => { const vi = document.querySelector('.vi-conn'), sc = _appScroller(vi), b = document.activeElement; return { key: vi.dataset.page, title: vi.querySelector('.int2-h').textContent, url: location.search + location.hash, y: Math.round(sc.scrollTop), on: b && b.dataset ? (b.dataset.dact || '') + ':' + (b.dataset.darg || '') : '', back: (vi.querySelector('.cnp-back') || {}).textContent || '' }; });
const settle = (ms = 350) => page.waitForTimeout(ms);
const press = (topic) => page.evaluate(async (t) => { const b = document.querySelector('#int-catalog [data-topic="' + t + '"] [data-dact="connMore"]'); b.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 250)); const top = b.getBoundingClientRect().top, y = _appScroller(b).scrollTop; b.focus({ preventScroll: true }); b.click(); return { top: Math.round(top), y: Math.round(y) }; }, topic);
const total = (t) => page.evaluate((t) => _clTopics(t)[0].rows.length, t);

let left;
section('It opens one long list, called what the category is called');
{
  left = await press('money'); await settle();
  const p = await at(), rows = await boxes(page), all = await total('money');
  ok(p.key === 'money' && p.title === 'Bank & money' && p.back === 'Connections' && p.y === 0, 'a page of its own, from its top, with the way back above its name', p);
  ok(/[?&]in=money(&|#)/.test(p.url) && /#\/integrations$/.test(p.url), 'with an address of its own', p.url);
  const t = await page.evaluate(() => ({ heads: [...document.querySelectorAll('.vi-conn h1,.vi-conn h2,.vi-conn h3,.vi-conn h4')].map(h => h.textContent), extra: document.querySelectorAll('#conn-sec, .conn-machine').length, hint: document.getElementById('int-q').placeholder }));
  ok(t.heads.join() === 'Bank & money' && !t.extra, 'its name is the only title on it: no country, no other part of Connections', t);
  ok(t.hint === 'Search in Bank & money', 'and the search says what it looks through', t.hint);
  ok(rows.length === 60 && all > 150, 'sixty to begin with, of ' + all, rows.length);
}

section('Where it is from stands in brackets, and the countries are mixed');
{
  for (let i = 0; i < 12 && await page.evaluate(() => !!document.querySelector('#int-catalog [data-dact="connNext"]')); i++) { await page.evaluate(() => { const sc = _appScroller(document.querySelector('.vi-conn')); sc.scrollTop = sc.scrollHeight; }); await settle(200); }
  const rows = await boxes(page), all = await total('money'), ids = rows.map(r => r.id);
  ok(rows.length === all && new Set(ids).size === all, 'scrolling down brings all of them, none twice, and the button goes when there is no more', [rows.length, all]);
  ok(MORE.filter(x => x[1] === 'money').every(x => ids.includes('w:' + x[3])) && LIST.filter(x => x[5] === 'money').every(x => ids.includes(x[0])), 'both kinds are in it');
  const says = (n) => (rows.find(r => r.name === n) || {}).says;
  ok(says('World 1') === 'World 1' && says('Mundi') === 'Mundi' && says('Madrid 1') === 'Madrid 1 (Spain)' && says('Kasa US1') === 'Kasa US1 (US)' && says('Kasa KR2') === 'Kasa KR2 (South Korea)' && says('Small 1') === 'Small 1', 'whose it is, behind the name; nothing behind one the world uses', ['World 1', 'Madrid 1', 'Kasa US1', 'Kasa KR2'].map(says));
  const i = (n) => rows.findIndex(r => r.name === n), order = [i('World 1'), i('Madrid 1'), i('Mundi'), i('Kasa ES1'), i('Berlin 1'), i('Kasa US1'), i('Small 1')];
  ok(order.every((n, k) => n >= 0 && (!k || n > order[k - 1])), 'the world’s first, then the visitor’s country’s, then what opens on the computer in the same order, then every other country', order);
  const others = rows.slice(i('Kasa US1')).filter(r => /^Kasa/.test(r.name)).map(r => r.from), round = LANDS.length - 1;
  ok(new Set(others.slice(0, round)).size === round && others.slice(0, 3 * round).every((f, k) => !k || f !== others[k - 1]), 'nobody scrolls through one country before meeting the next', others.slice(0, 2 * round));
}

section('Back is back at the button that was pressed');
{
  const place = () => page.evaluate(() => { const b = document.querySelector('#int-catalog [data-topic="money"] [data-dact="connMore"]'); return { top: Math.round(b.getBoundingClientRect().top), y: Math.round(_appScroller(b).scrollTop) }; });
  await page.click('.cnp-back'); await page.waitForSelector('.vi-conn[data-page=""]'); await settle();
  const p = await at(), b = await place();
  ok(p.title === 'Connections' && !/in=/.test(p.url) && left.y > 200 && Math.abs(b.top - left.top) <= 3, 'the page’s own Back: the button stands where it stood', { left, b, p });
  ok(p.on === 'connMore:money', 'and the keyboard is on it', p.on);
  /* The next one down, as the owner does it; and the browser's Back. */
  const l2 = await press('cars'); await settle(); ok((await at()).key === 'cars', 'the next one opens the same way'); await page.goBack(); await page.waitForSelector('.vi-conn[data-page=""]'); await settle();
  const p2 = await at(), b2 = await page.evaluate(() => Math.round(document.querySelector('#int-catalog [data-topic="cars"] [data-dact="connMore"]').getBoundingClientRect().top));
  ok(p2.on === 'connMore:cars' && Math.abs(b2 - l2.top) <= 3, 'the browser’s Back is the same', { l2, b2, p2 });
}

section('Forward, and another screen');
{
  await press('money'); await settle(); await page.evaluate(() => { const sc = _appScroller(document.querySelector('.vi-conn')); sc.scrollTop = 900; }); await settle(500);
  const top = () => page.evaluate(() => { const sc = _appScroller(document.querySelector('.vi-conn')), e = [...document.querySelectorAll('.cnl-row')].find(r => r.getBoundingClientRect().bottom > sc.getBoundingClientRect().top + 8); return [e.dataset.conn, Math.round(e.getBoundingClientRect().top)]; });
  const was = await top(); await page.goBack(); await settle(); await page.goForward(); await page.waitForSelector('.vi-conn[data-page="money"]'); await settle(); const now = await top();
  ok(now[0] === was[0] && Math.abs(now[1] - was[1]) <= 3, 'forward again: the same boxes in the same place', [was, now]);
  await page.evaluate(() => setTab('crew')); await settle(); const c = await page.evaluate(() => [S.tab, S.connPage, location.search]); ok(c[0] === 'crew' && !c[1] && !/in=/.test(c[2]), 'another screen takes the category out of the address', c);
  await page.evaluate(() => setTab('integrations')); await settle(); ok((await at()).key === '', 'and the sidebar’s Connections is Connections');
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3)); await app.close();

section('The keyboard, and the search on that page');
{
  const a = await connections(), p = a.page; await inCountry(p, 'ES'); await offerOnPage(p, '*', true); await showConnections(p);
  await p.evaluate(() => { window.IntersectionObserver = undefined; connMore('money'); }); await p.waitForTimeout(300);
  await p.focus('#int-catalog [data-dact="connNext"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const k = await p.evaluate(() => { const r = [...document.querySelectorAll('#int-catalog .cnl-row')]; return { n: r.length, on: r.indexOf(document.activeElement.closest('.cnl-row')) }; }); ok(k.n === 120 && k.on === 60, 'without scrolling: See more adds sixty and the keyboard is on the first new one', k);
  const q = async (t) => { await p.fill('#int-q', t); await p.waitForTimeout(80); return { rows: await boxes(p), t: await p.evaluate(() => (document.querySelector('.cnl-else') || {}).textContent || '') }; };
  const here = await q('kasa'), other = await q('sportland'), none = await q('zzqx');
  ok(here.rows.length === 60 && here.rows.every(r => /^Kasa/.test(r.name)) && !here.t, 'the search looks in this category', here.rows.length);
  ok(other.rows.length === 1 && other.rows[0].says === 'Sportland (Spain)' && other.t === 'Nothing called “sportland” is in Bank & money. This is what the other categories have.', 'and when it is somewhere else, it says so and shows it', other);
  ok(!none.rows.length, 'and nothing is nothing'); await p.click('#int-catalog .cnl-none button'); ok((await boxes(p)).length === 60 && await p.evaluate(() => document.querySelector('.vi-conn').dataset.page) === 'money', 'Clear search is this page again');
  await p.fill('#int-q', 'kasa'); await p.waitForTimeout(80); await p.evaluate(() => _paintIntegrations()); ok(await p.evaluate(() => [document.getElementById('int-q').value, document.querySelectorAll('.cnl-row').length].join()) === 'kasa,60', 'drawn again underneath, what was typed stays');
  ok(a.errors.length === 0, 'no page errors', a.errors.slice(0, 3)); await a.close();
}

section('A phone, and right to left');
await Promise.all([
  (async () => { const a = await connections({ viewport: { width: 390, height: 844 }, hasTouch: true }); await offerOnPage(a.page, '*', true); await showConnections(a.page); await a.page.evaluate(() => connMore('money')); await a.page.waitForTimeout(400);
    const r = await a.page.evaluate(() => { const b = document.querySelector('.cnp-back').getBoundingClientRect(); return { side: document.documentElement.scrollWidth - innerWidth, back: [Math.round(b.width), Math.round(b.height)], n: document.querySelectorAll('.cnl-row').length }; }); ok(r.side <= 0 && r.back[1] >= 44 && r.back[0] >= 44 && r.n === 60, 'on a phone nothing passes the edge and Back is a thumb wide', r); await a.close(); })(),
  (async () => { const a = await connections(); await offerOnPage(a.page, '*', true); await a.page.evaluate(() => _setLanguage('ar')); await showConnections(a.page); await a.page.evaluate(() => connMore('money')); await a.page.waitForTimeout(500);
    const r = await a.page.evaluate(() => { const b = document.querySelector('.cnp-back'), v = document.querySelector('.vi-conn .int2-h').getBoundingClientRect(), x = b.getBoundingClientRect(), s = getComputedStyle(b.querySelector('svg')).transform, n = [...document.querySelectorAll('.cnl-name')].find(e => /Kasa US1/.test(e.textContent)); return { side: v.right - x.right, arrow: s, says: n.textContent, dir: document.documentElement.dir }; });
    ok(r.dir === 'rtl' && r.side < 12 && /^matrix\(-1/.test(r.arrow), 'in Arabic Back stands on the right and its arrow points right', r); ok(/^Kasa US1 \(الولايات المتحدة\)$/.test(r.says), 'and the country is said in the language of the page', r.says); await a.close(); })(),
]);

section('A refresh, with the real server and the real list');
{
  const { APP_URL: _, ...keys } = await deploymentEnv(), L = await wholeSite({ env: keys }), v = await L.visitor('kim@example.com', { viewport: { width: 1280, height: 900 } }), p = v.page, page = () => p.waitForFunction(() => { const x = document.querySelector('.vi-conn[data-page]'); return x && x.dataset.page + '|' + x.querySelector('.int2-h').textContent + '|' + document.querySelectorAll('.cnl-row').length + '|' + location.search; }, null, { timeout: 20000 }).then(h => h.jsonValue());
  /* A category by its address, and what AMV signs in to itself is late: it waits for that, and does not become another page. */
  /* Held on the server, and asked for afresh: a page that looks at its requests keeps none of the answers it had. */
  const late = v.gate(/public-config/); await p.route(/public-config/, r => r.continue()); await p.goto(L.url + '/?in=calendar#/integrations'); await p.waitForTimeout(2500);
  const w = await p.evaluate(() => [location.search, (document.querySelector('.int2-h') || {}).textContent, document.querySelectorAll('.cnl-row').length]); late.open(); const then = await page();
  ok(/in=calendar/.test(w[0]) && w[1] === 'Calendar & scheduling' && !w[2] && /^calendar\|Calendar & scheduling\|[1-9]/.test(then), 'while the server has not answered the page keeps its name and its address, and then has its boxes', [w, then]);
  await p.goto(L.url + '/?in=money#/integrations'); const one = await page(); await p.reload(); const two = await page();
  ok(/^money\|Bank & money\|60\|\?in=money$/.test(one) && two === one, 'its address opens it, and a refresh stays on it', [one, two]);
  await p.goto(L.url + '/?in=nosuch#/integrations'); const none = await page(); ok(/^\|Connections\|\d+\|$/.test(none), 'an address that names no category is Connections, and the address says so', none);
  ok(v.errors.length === 0, 'no page errors', v.errors.slice(0, 3)); await L.close();
}
report(); done();

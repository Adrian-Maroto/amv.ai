/* CONNECTIONS ARE CATEGORIES WITH BOXES (owner, Dec 22, queue 43).

   "It's like email, money, home, housing, these categories, and then the boxes below. You only see the
   main ones, and then you press see more, then you see hundreds, and as you scroll down you're seeing
   things from Germany, from Spain, from China, from the US, from Mexico, Italy. And make sure that these
   are actually connected: you could literally click it, it sends you to the website, you connect."

   Read from the page as somebody uses it: the headings, how many boxes stand under each, what See more
   adds and under whose name, where the keyboard is afterwards, what the search finds - and EVERY box is
   pressed, and what leaves the page is read. A box that starts nothing is the fault this page had for a
   year. The long list here is made up (its countries are chosen); AMV's own connections and their order
   are the real ones, from the Worker and from connections.json. */
import { readFileSync } from 'node:fs';
import { bootApp } from '../lib/harness.mjs';
import { offerOnPage } from '../lib/offer.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const real = JSON.parse(readFileSync(ROOT + 'connections.json', 'utf8'));
/* Thirty the world uses, five that no report reaches, then Germany's nine, Spain's seven, Mexico's four, and Italy's two and Austria's one. */
const LIST = [], put = (n, cc, topic, tag) => { for (let i = 1; i <= n; i++) LIST.push(['x-' + tag + i + '-0000000' + (i % 10), tag.charAt(0).toUpperCase() + tag.slice(1) + ' ' + i, tag + i + '.com', i % 2 ? '' : 'login.' + tag + i + '.com', cc, topic]); };
put(30, '', 'money', 'world'); put(3, '', 'travel', 'trip'); put(2, '', 'more', 'other'); const KNOWN = LIST.length; put(5, '', 'money', 'small');
put(9, 'DE', 'money', 'berlin'); put(7, 'ES', 'money', 'madrid'); put(4, 'MX', 'money', 'puebla'); put(2, 'IT', 'money', 'torino'); put(1, 'AT', 'money', 'graz');
/* The place of the first that no report reaches: the page puts the list in the places AMV's own leave free. */
const ranked = (() => { const taken = new Set(Object.values(real.own)); let p = 0; for (let i = 0; ; p++) if (!taken.has(p) && i++ === KNOWN) return p; })();
const FILE = JSON.stringify({ month: real.month, ranked, own: real.own, list: LIST });
const MAIL = (() => { const t = /const MAIL_PROVIDERS = (\{[\s\S]*?\n\});/.exec(readFileSync(ROOT + 'src/worker/62-global-mail.js', 'utf8'))[1]; const m = (0, eval)('(' + t.replace(/\/\*[\s\S]*?\*\//g, '') + ')');
  return Object.entries(m).map(([id, p]) => ({ id, name: p.name, country: p.country, flag: p.flag, custom: !!p.custom, setup: p.setup, web: p.web || '', paused: p.paused ? 'paused' : '' })); })();

async function open(opts = {}) {
  const app = await bootApp({ tab: 'chat', blockServiceWorkers: true, viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' }, ...opts,
    beforeLoad: async (p) => { await p.route('**/connections.json', r => opts.gone ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: FILE })); } });
  const { page } = app;
  await page.evaluate((mail) => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    window.__left = []; window.__items = [];
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    const provs = {}; AMV_API.connectList = async () => ({ ok: true, configured: true, items: window.__items, providers: Object.values(provs) });
    window.__setProviders = () => { (_CONN_OFFER || []).forEach(f => { if (!/^remote:/.test(f.provider)) provs[f.provider] = { id: f.provider, name: f.provider, ready: true, scopes: (provs[f.provider] || { scopes: [] }).scopes.concat(f.grants || []) }; }); };
    AMV_API.connectStart = async (provider, scopes) => { window.__left.push(['provider', provider, scopes.join()]); return null; };
    AMV_API.remoteStart = async (app) => { window.__left.push(['service', app]); return null; };
    AMV_API.remoteList = async () => ({ ok: true, configured: true, apps: window.__remote || [] });
    AMV_API.mailProviders = async () => ({ ok: true, countries: 24, providers: mail });
  }, MAIL);
  return app;
}
const show = (page) => page.evaluate(async () => { __setProviders(); setTab('integrations'); for (let i = 0; i < 80 && !document.querySelector('#int-catalog .cnl-row, #int-catalog .cnl-none'); i++) await new Promise(r => setTimeout(r, 50)); });
const read = (page, topic) => page.evaluate((t) => { const s = document.querySelector('#int-catalog [data-topic="' + t + '"]'); if (!s) return null;
  const out = []; let place = ''; s.querySelector('.cnl').childNodes.forEach(n => { if (n.matches('.cnl-place')) place = n.textContent; else out.push({ name: n.querySelector('.cnl-name').textContent, sub: n.querySelector('.cnl-sub').textContent, place }); });
  return { title: s.querySelector('.cnl-h').textContent, rows: out, places: [...s.querySelectorAll('.cnl-place')].map(x => x.textContent), more: [...s.querySelectorAll('.cnl-more button')].map(b => b.textContent) }; }, topic);

const app = await open(), { page, errors } = app;
await page.evaluate(() => { try { localStorage.setItem(_scopeKey('amv_country'), JSON.stringify('ES')); } catch (e) {} });
await page.evaluate(() => { window._cwCountryGuess = () => 'ES'; _cwCountryGuess = () => 'ES'; });
await offerOnPage(page, '*', true); await show(page);

section('A heading per category, and the ones the world uses under it');
{
  const heads = await page.evaluate(() => [...document.querySelectorAll('#int-catalog .cnl-h')].map(h => h.textContent));
  ok(heads[0] === 'Email' && ['Calendar & scheduling', 'Chat & messaging', 'Files & documents', 'Bank & money', 'Travel'].every(h => heads.includes(h)) && heads[heads.length - 1] === 'More services', 'the categories, mail first and the unsorted last', heads);
  ok(new Set(heads).size === heads.length && heads.length > 8, 'each once', heads.length);
  const email = await read(page, 'email'), money = await read(page, 'money');
  ok(email.rows[0].name === 'Gmail' && ['Outlook and Hotmail', 'Yahoo Mail', 'iCloud Mail', 'AOL Mail'].every(n => email.rows.slice(0, 8).some(r => r.name === n)), 'Email opens on the mail the world uses', email.rows.map(r => r.name));
  ok(email.rows.length === 12 && money.rows.length === 12, 'twelve boxes, and no more until they are asked for', [email.rows.length, money.rows.length]);
  ok(money.rows.every(r => !/Berlin|Madrid|Puebla|Torino|Graz|Small/.test(r.name)) && money.places.length === 0 && money.more.join() === 'See more', 'the world’s first; a country’s come with See more', money);
  const far = email.rows.filter(r => /Movistar/.test(r.name)); ok(email.places.length === 0 && (!far.length || far[0].sub === 'Spain'), 'in the first dozen a country is said in the box, not over one box', far);
}

section('See more brings the rest, country by country, the visitor’s first');
{
  await page.focus('#int-catalog [data-topic="money"] [data-dact="connMore"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  const on = await page.evaluate(() => { const r = document.activeElement.closest('.cnl-row'); return { at: r ? [...document.querySelectorAll('#int-catalog [data-topic="money"] .cnl-row')].indexOf(r) : -1, tag: document.activeElement.tagName }; });
  ok(on.at === 12 && on.tag === 'BUTTON', 'a keyboard goes on to the first box that was not there', on);
  await page.keyboard.press('Tab'); const nx = await page.evaluate(() => [...document.querySelectorAll('#int-catalog [data-topic="money"] .cnl-row')].indexOf(document.activeElement.closest('.cnl-row'))); ok(nx === 13, 'and Tab to the one after it', nx);
  await page.focus('#int-q'); await page.evaluate(() => document.querySelector('#int-catalog [data-topic="email"] [data-dact="connMore"]').click()); await page.waitForTimeout(150); ok(await page.evaluate(() => document.activeElement.id) === 'int-q', 'a press by the mouse pulls nobody away from where they were');
  for (let i = 0; i < 8 && (await read(page, 'money')).more.join() !== 'Show fewer'; i++) { await page.evaluate(() => document.querySelector('#int-catalog [data-topic="money"] .cnl-more').scrollIntoView({ block: 'end' })); await page.waitForTimeout(350); }
  const m = await read(page, 'money'), names = m.rows.map(r => r.name);
  ok(m.more.join() === 'Show fewer', 'scrolling down adds the rest by itself, to the end', m.more);
  ok(LIST.filter(x => x[5] === 'money').every(x => names.includes(x[1])) && new Set(names).size === names.length, 'all of them, none twice', names.length);
  ok(m.places.join() === 'Spain,Germany,Mexico,Other countries,More', 'under each country’s name: the visitor’s, then the ones with most, then the small ones together, then the rest', m.places);
  const under = (p) => m.rows.filter(r => r.place === p).map(r => r.name); ok(under('Spain').every(n => /^Madrid/.test(n)) && under('Spain').length === 7 && under('Germany').length === 9 && under('Mexico').length === 4 && under('More').every(n => /^Small/.test(n)) && under('More').length === 5, 'and each under its own', m.places.map(p => [p, under(p).length]));
  const others = m.rows.filter(r => r.place === 'Other countries').map(r => r.name + '=' + r.sub); ok(others.sort().join() === 'Graz 1=Austria,Torino 1=Italy,Torino 2=Italy' && m.rows.filter(r => r.place === 'Spain').every(r => /madrid\d\.com/.test(r.sub)), 'a box says its country only where the heading does not', others);
  const firstCountry = names.findIndex(n => /Madrid/.test(n)); ok(names.slice(0, firstCountry).filter(n => /^World/.test(n)).length === 30, 'after everything the world uses', firstCountry);
  await page.evaluate(() => document.querySelector('#int-catalog [data-topic="money"] [data-dact="connFewer"]').click()); await page.waitForTimeout(250);
  const back = await page.evaluate(() => ({ n: document.querySelectorAll('#int-catalog [data-topic="money"] .cnl-row').length, on: document.activeElement.textContent, top: Math.round(document.querySelector('#int-catalog [data-topic="money"] .cnl-h').getBoundingClientRect().top) }));
  ok(back.n === 12 && back.on === 'See more' && back.top >= 0 && back.top < 400, 'Show fewer goes back to the dozen, with its heading where the eye is', back);
}

section('Another country moves its own heading up, and changes nothing else');
{
  const of = (cc) => page.evaluate((c) => { window._cwCountryGuess = () => c; _cwCountryGuess = () => c; _paintIntegrations(); return { ids: _clRows().map(r => r.id).sort().join(), first: [...document.querySelectorAll('#int-catalog .cnl-sec')].map(s => [...s.querySelectorAll('.cnl-row')].slice(0, 5).map(r => r.dataset.conn).join()).join('|'), money: [...new Set(_clTopics().find(t => t.id === 'money').rows.map(r => r.h))].join() }; }, cc);
  const de = await of('DE'), none = await of(''), es = await of('ES');
  ok(de.ids === es.ids && none.ids === es.ids && de.first === es.first && none.first === es.first, 'the same boxes, and the same first ones, in Germany, in Spain and where it is not known');
  ok(de.money === ',DE,ES,MX,+,-' && es.money === ',ES,DE,MX,+,-' && none.money === ',DE,ES,MX,+,-', 'only whose heading comes first after the world’s', [de.money, es.money, none.money]);
}

section('Every box connects');
{
  /* All of them, not the drawn ones: each is pressed by its own press, and must start its sign-in or open its own window. */
  const r = await page.evaluate(async () => {
    const dead = [], kinds = {}, rows = _clRows(); const wait = (t) => new Promise(r => setTimeout(r, t));
    for (const row of rows) {
      closeOvr(); __left.length = 0; await Promise.race([connGo(row.id), wait(40)]);
      let got = '';
      if (row.way === 'mail') { for (let i = 0; i < 40 && !document.getElementById('ml-prov'); i++) await wait(10); const p = document.getElementById('ml-prov'); got = p && p.value === row.id.slice(5) && document.getElementById('ml-pass') ? 'mailbox' : ''; }
      else if (row.way === 'bank') got = document.getElementById('bank-pane') ? 'bank' : '';
      else if (row.listed) { const b = document.getElementById('conn-go'), says = (document.querySelector('#conn-bg .cpk-eyebrow') || {}).textContent || ''; if (b && says.includes(row.at)) { b.click(); await wait(5); got = __left.length && __left[0][1] === row.id ? 'listed' : ''; } }
      else got = __left.length === 1 && (__left[0][0] === 'service' ? 'r:' + __left[0][1] === row.id : __left[0][1] === row.offer.provider && (row.offer.grants || []).every(g => __left[0][2].split(',').includes(g))) ? __left[0][0] : '';
      if (got) kinds[got] = (kinds[got] || 0) + 1; else dead.push([row.id, row.name, JSON.stringify(__left)]);
    }
    closeOvr(); return { n: rows.length, dead: dead.slice(0, 12), deadN: dead.length, kinds };
  });
  ok(r.deadN === 0, 'each of the ' + r.n + ' starts its own sign-in, or opens its own window', r);
  ok(r.kinds.provider > 15 && r.kinds.service > 25 && r.kinds.listed === LIST.length && r.kinds.mailbox > 40 && r.kinds.bank === 1, 'of every kind there is', r.kinds);
}

section('What the press says, and what stands in between');
{
  await page.evaluate(() => { closeOvr(); __left.length = 0; }); await page.click('#int-catalog [data-conn="gmail"] .cnl-go'); await page.waitForTimeout(150);
  const g = await page.evaluate(() => ({ left: __left.slice(), window: !!document.querySelector('#ovr .ov') }));
  ok(g.left.length === 1 && g.left[0].join('|') === 'provider|google|mail.read' && !g.window, 'Gmail goes straight to Google, asking to read mail and nothing else', g);
  await page.evaluate(() => { __left.length = 0; AMV_API.connectStart = async (p, s) => { __left.push([p]); await new Promise(r => setTimeout(r, 400)); return null; }; const go = () => document.querySelector('#int-catalog [data-conn="github"] .cnl-go').click(); go(); go(); _paintIntegrations(); go(); connGo('github'); });
  await page.waitForTimeout(120); const busy = await page.evaluate(() => { const b = document.querySelector('#int-catalog [data-conn="github"] .cnl-go'); return { t: b.textContent, off: b.disabled, busy: b.getAttribute('aria-busy') }; }); await page.waitForTimeout(700);
  const after = await page.evaluate(() => { const b = document.querySelector('#int-catalog [data-conn="github"] .cnl-go'); return { t: b.textContent, off: b.disabled, n: __left.length }; });
  ok(busy.t === 'Opening…' && busy.off && busy.busy === 'true' && after.n === 1 && after.t === 'Connect' && !after.off, 'the button says it is opening - also when the list is drawn again - a second press starts nothing, and it comes back if nothing opened', { busy, after });
  await page.evaluate(() => { closeOvr(); return connGo('mail:yahoo'); }); await page.waitForSelector('#ml-web');
  const y = await page.evaluate(() => ({ title: document.getElementById('ml-h').textContent, web: document.getElementById('ml-web').href, rel: document.getElementById('ml-web').rel, tab: document.getElementById('ml-web').target, pick: document.querySelectorAll('#ovr select').length, order: [...document.querySelectorAll('#ovr .ml-card > *')].map(e => e.id || e.className).join() }));
  ok(y.title === 'Connect Yahoo Mail' && y.web === 'https://mail.yahoo.com/' && y.tab === '_blank' && /noopener/.test(y.rel) && y.pick === 0, 'a mailbox’s window opens the mail provider first, in a tab of its own', y);
  await page.evaluate(() => closeOvr());
}

section('The search finds everything there is');
{
  const all = await page.evaluate(() => { const miss = []; _clRows().forEach(r => { if (!_clFind(r.name).some(x => x.id === r.id)) miss.push(r.name); }); return miss; });
  ok(all.length === 0, 'every one of them by its own name', all.slice(0, 10));
  const other = await page.evaluate(() => { const miss = []; let n = 0; (_CONN_OFFER || []).forEach(f => (f.aliases || []).forEach(a => { n++; if (!_clFind(a).some(x => x.id === f.id)) miss.push(a); })); return { n, miss }; });
  ok(other.n > 8 && !other.miss.length, 'and by every other name people have for it (' + other.n + ')', other.miss);
  const q = async (t) => { await page.fill('#int-q', t); await page.waitForTimeout(80); return page.evaluate(() => ({ names: [...document.querySelectorAll('#int-catalog .cnl-name')].map(x => x.textContent), subs: [...document.querySelectorAll('#int-catalog .cnl-sub')].map(x => x.textContent), heads: document.querySelectorAll('#int-catalog .cnl-h,#int-catalog .cnl-place').length, says: (document.querySelector('#int-catalog [role="status"]') || {}).textContent || '' })); };
  const h = await q('hotmail'), v = await q('berlin3.com'), ac = await q('movistár'), one = await q('GMAIL'), none = await q('zzqx');
  ok(h.names[0] === 'Outlook and Hotmail', 'by the name people call it', h.names); ok(v.names[0] === 'Berlin 3' && v.subs[0] === 'Germany', 'by its web address, and it says whose it is', v); ok(ac.names.some(n => /Movistar/.test(n)), 'without its accents or case', ac.names); ok(one.names[0] === 'Gmail', 'the closest first', one.names);
  ok(h.heads === 0, 'one list, no headings', h.heads);
  ok(/Nothing called “zzqx” can be connected yet/.test(none.says) && !none.names.length, 'and says so when there is nothing', none);
  await page.click('#int-catalog .cnl-none button'); const c = await page.evaluate(() => ({ v: document.getElementById('int-q').value, on: document.activeElement.id, n: document.querySelectorAll('#int-catalog .cnl-h').length })); ok(c.v === '' && c.on === 'int-q' && c.n > 8, 'Clear search brings the page back', c);
}

section('What is connected says so');
{
  const r = await page.evaluate(async () => {
    window.__items = [{ id: 'c1', provider: 'google', name: 'Google', account: 'sam@example.com', scopes: ['calendar.read'], at: Date.now() }]; window.__remote = [{ slug: 'notion', name: 'Notion', connected: true, at: Date.now() }, { slug: 'x-world1-00000001', name: 'World 1', connected: true, broken: true }];
    await _connLoad(true); await rmcpReload(); _paintIntegrations(); await new Promise(r => setTimeout(r, 200));
    const at = (id) => { const e = document.querySelector('#int-catalog [data-conn="' + id + '"]'); return e ? (e.querySelector('.cnl-on') ? 'on' : e.querySelector('.cnl-go').textContent) : 'none'; };
    return { cal: at('google-calendar'), mail: at('gmail'), notion: at('r:notion'), broken: at('x-world1-00000001'), above: !document.getElementById('conn-sec').hidden, rows: [...document.querySelectorAll('#conn-body .conn-row')].length };
  });
  ok(r.cal === 'on' && r.mail === 'Connect', 'a Google sign-in for the calendar is a connected calendar, and not a connected Gmail', r);
  ok(r.notion === 'on' && r.broken === 'Reconnect', 'a service’s own, and one that needs signing in again', r); ok(r.above && r.rows === 3, 'and they stand above the list, where they are let go of', r);
}

section('What the owner took off the page');
{
  const t = await page.evaluate(() => { document.getElementById('int-q').value = ''; _intSearch(''); return document.getElementById('vc').innerText; });
  ok(!/signs? you in at the service itself|gives AMV a key|not offered here yet|No connections are offered/i.test(t), 'no paragraph about keys, and it is not empty', t.slice(0, 200));
  ok(await page.evaluate(() => !document.querySelector('#vc .int-country, #vc select')), 'no country to pick');
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3)); await app.close();

section('A phone, right to left, and a server with less');
await Promise.all([
  (async () => { const a = await open({ viewport: { width: 390, height: 844 }, hasTouch: true }); await offerOnPage(a.page, '*', true); await show(a.page);
    const r = await a.page.evaluate(() => { const rows = [...document.querySelectorAll('#int-catalog [data-topic="email"] .cnl-row')], w = document.documentElement; return { n: rows.length, side: w.scrollWidth - innerWidth, small: [...document.querySelectorAll('#int-catalog button, .conn-machine summary')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 43.5).length, cut: rows.filter(x => [...x.querySelectorAll('.cnl-name')].some(e => e.scrollHeight > e.clientHeight + 2)).length }; });
    ok(r.n === 8 && r.side <= 0 && !r.small && !r.cut, 'a phone: eight at first, nothing past the edge, every button a thumb wide', r);
    await a.page.evaluate(async () => { document.documentElement.dir = 'rtl'; await new Promise(x => setTimeout(x, 100)); }); const m = await a.page.evaluate(() => { const c = document.querySelector('#int-catalog .cnl-row'), g = c.querySelector('.cnl-go').getBoundingClientRect(), n = c.querySelector('.cnl-name').getBoundingClientRect(); return g.right < n.left + 1; }); ok(m, 'and it turns with the language'); ok(!a.errors.length, 'no page errors', a.errors.slice(0, 2)); await a.close(); })(),
  (async () => { const a = await open(); await offerOnPage(a.page, 'gmail', false); await show(a.page);
    const r = await a.page.evaluate(() => ({ heads: [...document.querySelectorAll('#int-catalog .cnl-h')].map(h => h.textContent), rows: [...document.querySelectorAll('#int-catalog .cnl-name')].map(h => h.textContent) })); ok(r.heads.join() === 'Email' && r.rows.join() === 'Gmail', 'a server with Gmail alone shows Gmail alone: no mailbox it could not keep, no service it would refuse', r);
    await a.page.evaluate(() => { _CONN_OFFER = []; _paintIntegrations(); }); await a.page.waitForTimeout(150); ok(/Connecting accounts is not switched on here yet/.test(await a.page.evaluate(() => document.getElementById('int-catalog').textContent)), 'and one with nothing says that it is not switched on'); await a.close(); })(),
  (async () => { const a = await open({ gone: true }); await offerOnPage(a.page, '*', true); await show(a.page); await a.page.waitForTimeout(1500);
    const n = await a.page.evaluate(() => [...document.querySelectorAll('#int-catalog .cnl-name')].map(h => h.textContent)); ok(n.includes('Gmail') && n.includes('Notion') && !n.some(x => /^World/.test(x)), 'the long list cannot be read: AMV’s own are still there', n.length); await a.close(); })(),
  (async () => { const a = await open({ user: null }); await a.page.evaluate(() => { document.getElementById('ovr').innerHTML = ''; setTab('integrations'); }); await a.page.waitForTimeout(300);
    ok(/Create a free account to use Connections/.test(await a.page.evaluate(() => (document.getElementById('ovr') || {}).textContent || '')), 'without an account the way in is an account, and the page is called by its name'); await a.close(); })(),
]);
report(); done();

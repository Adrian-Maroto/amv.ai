/* CONNECTIONS ARE CATEGORIES WITH BOXES (owner, Dec 22 and 23, queue 43 and 61).

   "It's like email, money, home, housing, these categories, and then the boxes below. You only see the
   main ones, and then you press see more ... And it shouldn't be like other countries, as Spain, Korea,
   Germany as a title: in the parentheses next to the name it should say where it's from. And make sure
   that these are actually connected: you could literally click it, it sends you to the website."

   Read from the page as somebody uses it: the headings, what stands under each and in what order, whose
   it is in brackets, what the search finds - and EVERY box is pressed, and what leaves the page is read.
   A box that starts nothing is the fault this page had for a year. (See more: see-more-is-a-page-of-its-own.) */
import { offerOnPage } from '../lib/offer.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { LIST, MORE, connections, inCountry, showConnections, boxes, ownComputer } from '../lib/connections.mjs';

const app = await connections(), { page, errors } = app;
await inCountry(page, 'ES'); await offerOnPage(page, '*', true); await showConnections(page);
const under = (t) => boxes(page, '#int-catalog [data-topic="' + t + '"]');

section('A heading per category, and the ones the world uses under it');
{
  const heads = await page.evaluate(() => [...document.querySelectorAll('#int-catalog h1,#int-catalog h2,#int-catalog h3,#int-catalog h4')].map(h => h.textContent));
  ok(heads[0] === 'Email' && ['Calendar & scheduling', 'Chat & messaging', 'Files & documents', 'Bank & money', 'Travel', 'Shopping'].every(h => heads.includes(h)) && heads[heads.length - 1] === 'More services', 'the categories, mail first and the unsorted last', heads);
  ok(new Set(heads).size === heads.length && heads.length > 8 && !heads.some(h => /Spain|Germany|Mexico|countr/i.test(h)), 'each once, and no country is a title', heads);
  const email = await under('email'), money = await under('money'), shop = await under('shop');
  ok(email[0].name === 'Gmail' && ['Outlook and Hotmail', 'Yahoo Mail', 'iCloud Mail', 'AOL Mail'].every(n => email.slice(0, 8).some(r => r.name === n)), 'Email opens on the mail the world uses', email.map(r => r.name));
  ok(email.length === 12 && money.length === 12 && money[0].name === 'Your bank' && money.slice(1).every(r => /^World|^PayPal$/.test(r.name) && !r.from), 'twelve boxes and no more, what the world uses first', money.map(r => r.says));
  const far = email.filter(r => /Movistar/.test(r.name)); ok(far.length === 1 && far[0].from === '(Spain)' && /Movistar.* \(Spain\)$/.test(far[0].says), 'the visitor’s country’s own is among them, and says so in brackets behind its name', far);
  const mine = shop.filter(r => r.pc).map(r => r.says + ' ' + r.sub);
  ok(mine.join(' | ') === 'Globo Shop globoshop.com | Sportland (Spain) sportland.es | Rapido (Colombia) rapido.com', 'then what opens on the computer: the world’s, the visitor’s own address of a brand, another country’s with whose it is', mine);
  ok(shop.filter(r => r.pc).every((r, i, a) => shop.indexOf(r) === shop.length - a.length + i), 'and all of those after what signs in directly', shop.map(r => [r.name, r.pc]));
  const key = await page.evaluate(() => { const k = document.querySelector('.cnl-key'); return k && { t: k.textContent, n: document.querySelectorAll('.cnl-key').length, svg: k.querySelectorAll('svg').length, first: document.querySelector('#int-q').getBoundingClientRect().bottom < k.getBoundingClientRect().top }; });
  ok(key && key.n === 1 && key.svg === 1 && key.first && key.t === 'Opens in a browser window on your computer, where you sign in yourself.', 'one line under the search says what the small screen means', key);
  ok(shop.filter(r => r.pc).every(r => r.go === 'Connect') && await page.evaluate(() => [...document.querySelectorAll('.cnl-site .cnl-pc')].every(x => x.getAttribute('aria-label') === 'Opens on your computer')), 'and it says so to somebody who cannot see it');
}

section('Another country moves its own up, and changes nothing else');
{
  const of = async (cc) => { await inCountry(page, cc); return page.evaluate(() => { _paintIntegrations(); const t = _clTopics(), m = t.find(x => x.id === 'money').rows; return { n: _clRows().length, world: m.filter(r => !r.g).map(r => r.id).join(), next: m.filter(r => r.g && r.g !== '-').slice(0, 3).map(r => r.name).join() }; }); };
  const de = await of('DE'), none = await of(''), es = await of('ES');
  ok(de.n === es.n && none.n === es.n && de.world === es.world && none.world === es.world, 'the same boxes, and the same ones first, in Germany, in Spain and where it is not known', [de.n, es.n, none.n]);
  ok(de.next === 'Berlin 1,Berlin 2,Berlin 3' && es.next === 'Madrid 1,Madrid 2,Madrid 3' && none.next === 'Kasa US1,Kasa DE1,Kasa ES1' || none.next.startsWith('Berlin 1'), 'only whose own comes first after the world’s', [de.next, es.next, none.next]);
}

section('Every box connects');
{
  /* All of them, not the drawn ones: each is pressed by its own press, and must start its sign-in or open its own window. */
  const r = await page.evaluate(async () => {
    const dead = [], kinds = {}, rows = _clRows(); const wait = (t) => new Promise(r => setTimeout(r, t));
    for (const row of rows) {
      closeOvr(); __left.length = 0; await Promise.race([connGo(row.id), wait(40)]);
      let got = '';
      if (row.web) { const t = (document.getElementById('conn-t') || {}).textContent, says = (document.querySelector('#conn-bg .cpk-eyebrow') || {}).textContent || '', host = new URL(row.at).hostname.replace(/^www\./, ''); got = t === 'Connect to ' + row.name && says === 'You will sign in at ' + host && (host === row.site || host.endsWith('.' + row.site)) && /^https:\/\//.test(row.at) ? 'computer' : ''; }
      else if (row.way === 'mail') { for (let i = 0; i < 40 && !document.getElementById('ml-prov'); i++) await wait(10); const p = document.getElementById('ml-prov'); got = p && p.value === row.id.slice(5) && document.getElementById('ml-pass') ? 'mailbox' : ''; }
      else if (row.way === 'bank') got = document.getElementById('bank-pane') ? 'bank' : '';
      else if (row.listed) { const b = document.getElementById('conn-go'), says = (document.querySelector('#conn-bg .cpk-eyebrow') || {}).textContent || ''; if (b && says.includes(row.at)) { b.click(); await wait(5); got = __left.length && __left[0][1] === row.id ? 'listed' : ''; } }
      else got = __left.length === 1 && (__left[0][0] === 'service' ? 'r:' + __left[0][1] === row.id : __left[0][1] === row.offer.provider && (row.offer.grants || []).every(g => __left[0][2].split(',').includes(g))) ? __left[0][0] : '';
      if (got) kinds[got] = (kinds[got] || 0) + 1; else dead.push([row.id, row.name, JSON.stringify(__left)]);
    }
    closeOvr(); return { n: rows.length, dead: dead.slice(0, 12), deadN: dead.length, kinds };
  });
  ok(r.deadN === 0, 'each of the ' + r.n + ' starts its own sign-in, or opens its own window', r);
  ok(r.kinds.provider > 15 && r.kinds.service > 25 && r.kinds.listed === LIST.length && r.kinds.mailbox > 40 && r.kinds.bank === 1 && r.kinds.computer === MORE.length, 'of every kind there is, and what the file should not hold is not among them', r.kinds);
}

section('What the press says, and what stands in between');
{
  await page.evaluate(() => { closeOvr(); __left.length = 0; }); await page.click('#int-catalog [data-conn="gmail"] .cnl-go'); await page.waitForTimeout(150);
  const g = await page.evaluate(() => ({ left: __left.slice(), window: !!document.querySelector('#ovr .ov') }));
  ok(g.left.length === 1 && g.left[0].join('|') === 'provider|google|mail.read' && !g.window, 'Gmail goes straight to Google, asking to read mail and nothing else', g);
  await page.evaluate(() => { __left.length = 0; AMV_API.connectStart = async (p, s) => { __left.push([p]); await new Promise(r => setTimeout(r, 400)); return null; }; const go = () => document.querySelector('#int-catalog [data-conn="github"] .cnl-go').click(); go(); setTimeout(() => { _paintIntegrations(); go(); }, 60); });
  await page.waitForTimeout(120); const busy = await page.evaluate(() => { const b = document.querySelector('#int-catalog [data-conn="github"] .cnl-go'); return { t: b.textContent, off: b.disabled, busy: b.getAttribute('aria-busy') }; }); await page.waitForTimeout(700);
  const after = await page.evaluate(() => { const b = document.querySelector('#int-catalog [data-conn="github"] .cnl-go'); return { t: b.textContent, off: b.disabled, n: __left.length }; });
  ok(busy.t === 'Opening…' && busy.off && busy.busy === 'true' && after.n === 1 && after.t === 'Connect' && !after.off, 'the button says it is opening - also when the list is drawn again - a second press starts nothing, and it comes back if nothing opened', [busy, after]);
  await page.evaluate(() => { closeOvr(); return connGo('mail:yahoo'); }); await page.waitForSelector('#ml-web');
  const y = await page.evaluate(() => ({ title: document.getElementById('ml-h').textContent, web: document.getElementById('ml-web').href, rel: document.getElementById('ml-web').rel, tab: document.getElementById('ml-web').target, pick: document.querySelectorAll('#ml-prov option').length ? +!document.getElementById('ml-prov').hidden && +(document.getElementById('ml-prov').type !== 'hidden') : 0 }));
  ok(y.title === 'Connect Yahoo Mail' && y.web === 'https://mail.yahoo.com/' && y.tab === '_blank' && /noopener/.test(y.rel) && y.pick === 0, 'a mailbox’s window opens the mail provider first, in a tab of its own', y);
  await page.evaluate(() => closeOvr());
}

section('The search finds everything there is');
{
  const all = await page.evaluate(() => { const miss = []; _clRows().forEach(r => { if (!_clFind(r.name).some(x => x.id === r.id)) miss.push(r.name); }); return miss; });
  ok(all.length === 0, 'every one of them by its own name', all.slice(0, 10));
  const other = await page.evaluate(() => { const miss = []; let n = 0; (_CONN_OFFER || []).forEach(f => (f.aliases || []).forEach(a => { n++; if (!_clFind(a).some(x => x.id === f.id)) miss.push(a); })); return { n, miss }; });
  ok(other.n > 8 && !other.miss.length, 'and by every other name people have for it (' + other.n + ')', other.miss);
  const q = async (t) => { await page.fill('#int-q', t); await page.waitForTimeout(80); return { rows: await boxes(page), heads: await page.evaluate(() => document.querySelectorAll('#int-catalog .cnl-h').length), says: await page.evaluate(() => document.getElementById('int-catalog').textContent) }; };
  const h = await q('hotmail'), v = await q('berlin3.com'), ac = await q('movistár'), one = await q('GMAIL'), jp = await q('カーセンサー'), none = await q('zzqx');
  ok(h.rows[0].name === 'Outlook and Hotmail' && h.heads === 0, 'by the name people call it, in one list without headings', h.rows.map(r => r.says));
  ok(v.rows[0].says === 'Berlin 3 (Germany)', 'by its web address, and it says whose it is', v.rows[0]); ok(ac.rows.some(r => /Movistar/.test(r.name)) && one.rows[0].name === 'Gmail', 'without its accents or capitals', ac.rows.map(r => r.name));
  ok(jp.rows.length === 1 && jp.rows[0].says === 'Carsensor (Japan)', 'by its name in its own letters', jp.rows);
  ok(/Nothing called “zzqx” can be connected yet/.test(none.says) && !none.rows.length, 'and says so when there is nothing', none);
  const mailDE = await page.evaluate(() => _clRows().filter(r => r.way === 'mail' && r.g === 'DE').length), land = await q('Germany'), part = await q('germ'), br = land.rows.find(r => r.name === 'Sportland');
  ok(mailDE > 0 && land.rows.length === mailDE + 9 + 12 + 1 && land.rows.every(r => r.from === '(Germany)') && br && br.sub === 'sportland.de', 'a country’s name brings what people there use, with the address they use there', [land.rows.length, br]);
  ok(part.rows.filter(r => r.from === '(Germany)').length === land.rows.length, 'also when only the start of it is typed', part.rows.length);
  await page.evaluate(() => document.querySelector('#int-catalog [data-conn="w:sportland.fr@DE"] .cnl-go').click()); ok(await page.evaluate(() => document.querySelector('#conn-bg .cpk-eyebrow').textContent) === 'You will sign in at sportland.de', 'and pressing it opens that address'); await page.evaluate(() => closeOvr());
  await q('zzqx'); await page.click('#int-catalog .cnl-none button'); const c = await page.evaluate(() => ({ v: document.getElementById('int-q').value, on: document.activeElement.id, n: document.querySelectorAll('#int-catalog .cnl-h').length })); ok(c.v === '' && c.on === 'int-q' && c.n > 8, 'Clear search brings the categories back, with the keyboard in the box', c);
}

section('What is connected says so');
{
  const r = await page.evaluate(async () => {
    window.__items = [{ id: 'c1', provider: 'google', name: 'Google', account: 'sam@example.com', scopes: ['calendar.read'], at: Date.now() }]; window.__remote = [{ slug: 'notion', name: 'Notion', connected: true, at: Date.now() }, { slug: 'x-world1-00000001', name: 'World 1', connected: true, broken: true, at: Date.now() }];
    await _connLoad(true); await rmcpReload(); _paintIntegrations(); await new Promise(r => setTimeout(r, 200));
    const at = (id) => { const e = document.querySelector('#int-catalog [data-conn="' + id + '"]'); return e ? (e.querySelector('.cnl-on') ? 'on' : e.querySelector('.cnl-go').textContent) : 'none'; };
    return { cal: at('google-calendar'), mail: at('gmail'), notion: at('r:notion'), broken: at('x-world1-00000001'), above: !document.getElementById('conn-sec').hidden, rows: [...document.querySelectorAll('#conn-body .conn-row')].length };
  });
  ok(r.cal === 'on' && r.mail === 'Connect', 'a Google sign-in for the calendar is a connected calendar, and not a connected Gmail', r);
  ok(r.notion === 'on' && r.broken === 'Reconnect', 'a service’s own, and one that needs signing in again', r); ok(r.above && r.rows === 3, 'and they stand above the list, where they are let go of', r);
}

section('What opened in a window on the computer says that it opened, and never that it is connected');
{
  /* AMV cannot see whether somebody signed in there, so it must not say so. */
  await ownComputer(page);
  const row = () => page.evaluate(() => { const e = [...document.querySelectorAll('#int-catalog .cnl-row')].find(x => /^Kasa ES1\b/.test(x.querySelector('.cnl-name').textContent)); return e ? { on: !!e.querySelector('.cnl-on'), sub: e.querySelector('.cnl-sub').textContent.trim(), go: (e.querySelector('.cnl-go') || {}).textContent || '' } : null; });
  await page.evaluate(() => _intSearch('kasa es1')); const before = await row();
  await page.evaluate(() => [...document.querySelectorAll('#int-catalog .cnl-row')].find(x => /^Kasa ES1\b/.test(x.querySelector('.cnl-name').textContent)).querySelector('.cnl-go').click()); await page.waitForSelector('#conn-go'); await page.click('#conn-go');
  await page.waitForFunction(() => /is open on your computer/.test((document.getElementById('conn-t') || {}).textContent || ''), null, { timeout: 8000 });
  await page.evaluate(() => { closeOvr(); _paintIntegrations(); }); const after = await row();
  await page.evaluate(() => { BRIDGE.token = 'tok-2'; _paintIntegrations(); }); const other = await row();
  await page.evaluate(() => { BRIDGE.connected = false; BRIDGE.token = ''; _intSearch(''); });
  ok(before && !before.on && before.go === 'Connect', 'before the press it is a box to connect', before);
  ok(after && !after.on && after.sub === 'Opened on your computer' && after.go === 'Open again', 'after it, the box says it was opened there and offers to open it again', after);
  ok(other && !other.on && other.go === 'Connect', 'and on a computer connected anew it starts from the beginning', other);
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
  (async () => { const a = await connections({ viewport: { width: 390, height: 844 }, hasTouch: true }); await offerOnPage(a.page, '*', true); await showConnections(a.page);
    const r = await a.page.evaluate(() => { const rows = [...document.querySelectorAll('#int-catalog [data-topic="email"] .cnl-row')], w = document.documentElement; return { n: rows.length, side: w.scrollWidth - innerWidth, small: [...document.querySelectorAll('#int-catalog .cnl-go')].filter(b => { const x = b.getBoundingClientRect(); return x.width && (x.width < 44 || x.height < 43.5); }).length, cut: rows.filter(c => c.querySelector('.cnl-go').getBoundingClientRect().right > innerWidth).length }; });
    ok(r.n === 8 && r.side <= 0 && !r.small && !r.cut, 'a phone: eight at first, nothing past the edge, every button a thumb wide', r);
    await a.page.evaluate(async () => { document.documentElement.dir = 'rtl'; await new Promise(x => setTimeout(x, 100)); }); const m = await a.page.evaluate(() => { const c = document.querySelector('#int-catalog .cnl-row'), g = c.querySelector('.cnl-go').getBoundingClientRect(), t = c.querySelector('.cnl-txt').getBoundingClientRect(); return g.right <= t.left + 1; }); ok(m, 'and mirrored, the button is on the other side'); await a.close(); })(),
  (async () => { const a = await connections({ gone: 'more' }); await offerOnPage(a.page, 'gmail', false); await showConnections(a.page);
    const r = await a.page.evaluate(() => ({ heads: [...document.querySelectorAll('#int-catalog .cnl-h')].map(h => h.textContent), rows: [...document.querySelectorAll('#int-catalog .cnl-name')].map(h => h.textContent), key: !!document.querySelector('.cnl-key') })); ok(r.heads.join() === 'Email' && r.rows.join() === 'Gmail' && !r.key, 'a server with one connection shows one, and no line about computers', r);
    await a.page.evaluate(() => { _CONN_OFFER = []; _paintIntegrations(); }); await a.page.waitForTimeout(150); ok(/Connecting accounts is not switched on here yet/.test(await a.page.evaluate(() => document.getElementById('int-catalog').textContent)), 'and one with none says so'); await a.close(); })(),
  (async () => { const a = await connections({ gone: 'all' }); await offerOnPage(a.page, '*', true); await showConnections(a.page); await a.page.waitForTimeout(1500);
    const n = await a.page.evaluate(() => [...document.querySelectorAll('#int-catalog .cnl-name')].map(h => h.textContent)); ok(n.includes('Gmail') && n.includes('Notion') && !n.some(x => /^World/.test(x)), 'the long lists cannot be read: AMV’s own are still there', n.length); await a.close(); })(),
  (async () => { const a = await connections({ user: null }); await a.page.evaluate(() => { document.getElementById('ovr').innerHTML = ''; setTab('integrations'); }); await a.page.waitForTimeout(300);
    ok(/Create a free account to use Connections/.test(await a.page.evaluate(() => (document.getElementById('ovr') || {}).textContent || '')), 'without an account the way in is an account, and the page is called by its name'); await a.close(); })(),
]);
report(); done();

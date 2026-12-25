/* THE DESIGN AUDIT'S ROWS HOLD, PART THREE (Build 26 audit, Dec 21 onward).
   Same rule as the first two: each section asserts what its row says, and each
   was seen to fail with the fix taken out. Its own file so it stays quick. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync, readdirSync } from 'node:fs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, tab: 'chat', user: { name: 'Ana', email: 'ana@example.com', ini: 'A' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A215: while Google’s picker is open AMV has a way to it and a way out, and the window itself never waits for ever');
{
  const ctx = page.context();
  await ctx.route(/apis\.google\.com|accounts\.google\.com/, r => r.abort());
  await page.evaluate(() => {
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    AMV_API._fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, configured: true, clientId: 'cid', apiKey: 'k', appId: '123456789012' }) });
  });
  const popP = ctx.waitForEvent('page');
  const res = page.evaluate(() => _gPickFile().then(r => ({ r }), e => ({ e: e.message })));
  await page.waitForSelector('#modal-ok'); await page.click('#modal-ok');
  const pop = await popP; await pop.waitForSelector('button', { timeout: 15000 });
  const w = await pop.evaluate(() => ({ say: document.getElementById('say').textContent, role: document.getElementById('say').getAttribute('role'), b: [...document.querySelectorAll('button')].map(x => x.textContent) }));
  ok(/could not load/.test(w.say) && w.role === 'status' && w.b.join() === 'Try again,Close', 'the window says Google did not load, with Try again and Close', w);
  await Promise.all([pop.waitForEvent('load'), pop.click('button')]); await pop.waitForSelector('button', { timeout: 15000 });
  await page.waitForFunction(() => /Google’s window/.test(document.getElementById('ovr').textContent));
  const mine = await page.evaluate(() => ({ t: document.getElementById('ovr').textContent, ok: document.getElementById('modal-ok').textContent }));
  ok(/Nothing is shared with AMV until you pick/.test(mine.t) && mine.ok === 'Show the window', 'trying again does not end the choice, and AMV still says where to look', mine);
  await page.click('#modal-cancel'); const r = await res; await page.waitForTimeout(300);
  ok(r.e === 'No file was chosen.' && pop.isClosed(), 'and Cancel in AMV closes Google’s window too', r);
}

section('A215: a shared page that is slow offers another try, and a cut link says what happened');
{
  const link = 'art=' + Buffer.from(JSON.stringify({ k: 'art', t: 'My page', h: true, c: '<p>Hi</p>' })).toString('base64');
  const share = await bootApp({ tab: 'chat' }); const p = share.page;
  const slow = await p.evaluate(async (link) => {
    _SHARED_SLOW = 50; const real = window._previewSend; _previewSend = () => {};
    location.hash = link; const out = { shown: _checkSharedArtifact(), first: document.querySelector('.shared-wait').textContent };
    await new Promise(x => setTimeout(x, 200)); out.slow = document.querySelector('.shared-wait').textContent;
    _previewSend = real; _SHARED_SLOW = 8000; document.querySelector('.shared-wait button').click();
    for (let i = 0; i < 80 && document.querySelector('.shared-wait'); i++) await new Promise(x => setTimeout(x, 100));
    out.after = !!document.querySelector('.shared-wait'); out.named = document.querySelector('.shared-art-frame').title; return out;
  }, link);
  ok(/^Loading/.test(slow.first) && /longer than it should\. Try again$/.test(slow.slow), 'it says it is loading, then that it is slow, with Try again', slow);
  ok(slow.after === false && slow.named === 'My page', 'and the wait goes when the page is there', slow);
  const cut = await p.evaluate((link) => { location.hash = link.slice(0, 40); const a = _checkSharedArtifact(), t = document.body.textContent; location.hash = 'share=xx%%'; const b = _checkSharedView(); return { a, b, t, t2: document.body.textContent }; }, link);
  ok(cut.a && cut.b && /This shared link is incomplete/.test(cut.t) && /This shared link is incomplete/.test(cut.t2), 'a link cut short says so instead of showing AMV’s front page', cut);
  await share.close();
}

section('A194: sign-in, sign-up and reset share one size of button and field, and one blue button');
{
  const r = await page.evaluate(async () => {
    const see = root => { const v = e => e.getClientRects().length > 0; const btn = [...root.querySelectorAll('button')].filter(v), blue = getComputedStyle(document.documentElement).getPropertyValue('--accent-fill').trim();
      const probe = document.createElement('i'); probe.style.background = 'var(--accent-fill)'; root.append(probe); const fill = getComputedStyle(probe).backgroundColor; probe.remove();
      const box = [...root.querySelectorAll('.gbtn,.btn')].filter(v), f = [...root.querySelectorAll('input')].filter(e => v(e) && e.tabIndex >= 0);
      return { blue: btn.filter(b => getComputedStyle(b).backgroundColor === fill).length, h: [...new Set(box.map(b => Math.round(b.getBoundingClientRect().height)))], round: [...new Set(box.map(b => parseFloat(getComputedStyle(b).borderTopLeftRadius) >= 22))], fh: [...new Set(f.map(b => Math.round(b.getBoundingClientRect().height)))], surface: getComputedStyle(root.querySelector('.ob') || root.querySelector('.fp-modal')).backgroundColor }; };
    const out = {}, o = document.getElementById('ovr');
    openAuth('login'); await new Promise(x => setTimeout(x, 300)); out.login = see(o); openAuth('signup'); await new Promise(x => setTimeout(x, 300)); out.signup = see(o);
    openForgot('a@b.co'); await new Promise(x => setTimeout(x, 300)); out.reset = see(o); closeOvr(); return out;
  });
  const all = Object.values(r);
  ok(all.every(x => x.blue === 1), 'each has exactly one blue button', r);
  ok(all.every(x => x.h.join() === '44' && x.round.join() === 'true' && x.fh.length === 1) && new Set(all.map(x => x.fh[0])).size === 1, 'and every button and field is the same size', r);
}

section('A195: Google, a passkey and a company say they are waiting, can be cancelled, and can be tried again');
{
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(x => setTimeout(x, ms)), out = {}; const b = id => document.getElementById(id), stop = () => document.querySelector('.auth-stop');
    const st = id => ({ t: b(id).textContent.trim(), off: b(id).disabled, busy: b(id).getAttribute('aria-busy') });
    const sso = AMV_API.ssoStart, pk = AMV_API.passkeySignin; const err = () => b('auth-err').textContent;
    openAuth('login'); await wait(100); const label = st('pk-btn').t;
    let aborted = false; AMV_API.passkeySignin = (sig) => new Promise((_, no) => sig.addEventListener('abort', () => { aborted = true; no(Object.assign(new Error('x'), { name: 'AbortError' })); }));
    b('pk-btn').click(); await wait(30); out.pkWait = st('pk-btn'); stop().click(); await wait(30); out.pkAfter = [st('pk-btn'), aborted, err(), !!stop(), document.activeElement.id]; out.label = label;
    AMV_API.passkeySignin = async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }; b('pk-btn').click(); await wait(50); out.pkFail = [err(), st('pk-btn').off];
    b('a-email').value = 'ana@acme.com'; let went = 0, answer; AMV_API.ssoStart = () => new Promise(ok => { went++; answer = ok; });
    b('auth-sso').click(); await wait(30); out.ssoWait = st('auth-sso'); b('auth-sso').click(); stop().click(); answer({ sso: true, url: 'https://login.example/' }); await wait(50); out.sso = [went, st('auth-sso').t, location.pathname];
    let cb, cancelled = 0; window.google = { accounts: { id: { prompt: f => { cb = f; }, cancel: () => { cancelled++; } } } }; saveStr('amv_gauth', 'cid');
    b('g-btn').click(); await wait(30); out.gWait = st('g-btn'); cb({ isNotDisplayed: () => true }); await wait(30); out.gFail = [err(), st('g-btn').off, !!b('g-btn').querySelector('svg')];
    b('g-btn').click(); await wait(30); stop().click(); out.gCancel = cancelled; saveStr('amv_gauth', ''); delete window.google;
    AMV_API.ssoStart = sso; AMV_API.passkeySignin = pk; closeOvr(); return out;
  });
  ok(r.pkWait.t === 'Waiting for your passkey…' && r.ssoWait.t === 'Opening your company’s sign-in…' && r.gWait.t === 'Waiting for Google…' && [r.pkWait, r.ssoWait, r.gWait].every(x => x.off && x.busy === 'true'), 'the one pressed says what it is waiting for, and cannot be pressed twice', r);
  ok(r.pkAfter[0].t === r.label && !r.pkAfter[0].off && r.pkAfter[1] && r.pkAfter[2] === '' && !r.pkAfter[3] && r.pkAfter[4] === 'pk-btn', 'Cancel ends it, says nothing went wrong, and leaves you on the button', r.pkAfter);
  ok(r.sso[0] === 1 && /company/.test(r.sso[1]) && r.gCancel === 1, 'a company’s answer after Cancel takes you nowhere, and Google’s window is closed', r);
  ok(/prompt was closed/.test(r.pkFail[0]) && !r.pkFail[1] && /not available here/.test(r.gFail[0]) && !r.gFail[1] && r.gFail[2], 'what went wrong is said in the form, with the button whole and ready again', r);
}

section('A184: one name, Connections, in the menu, Settings, search and every sentence');
{
  const r = await page.evaluate(async () => {
    const out = {}; S.user = { name: 'Ana', email: 'ana@example.com', ini: 'A' };
    document.getElementById('nav-av').click(); await new Promise(x => setTimeout(x, 200)); out.menu = document.querySelector('.prof-item[data-ptab="integrations"]').textContent.trim(); document.body.click();
    out.settings = USER_SET_SECTIONS.find(x => x.id === 'integrations').label; out.search = _paletteCommands().filter(c => /onnections/.test(c.label)).map(c => c.label);
    setTab('integrations'); for (let i = 0; i < 60 && !document.querySelector('.int2-h'); i++) await new Promise(x => setTimeout(x, 100)); out.page = document.querySelector('.int2-h').textContent; out.crumb = _TAB_LABELS.integrations;
    setTab('chat'); return out;
  });
  ok([r.menu, r.settings, r.page, r.crumb].every(x => x === 'Connections') && r.search.includes('Settings: Connections'), 'the menu, the page, Settings and search all say Connections', r);
  /* The words on every other screen, and in what the server answers. "Connector" stays the word for a program run on your computer. */
  const left = [];
  for (const dir of readdirSync('src').filter(d => !['i18n', 'fonts'].includes(d))) for (const f of readdirSync('src/' + dir).filter(x => x.endsWith('.js'))) {
    const code = readFileSync('src/' + dir + '/' + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const m of code.matchAll(/['"`>][^'"`<>\n]*\b(Integrations|(?:in|under|Settings,|Settings ->) Connect(?:ors|ed accounts))\b[^'"`<>\n]*/g)) if (!/^'Integrations$/.test(m[0]) || f !== '06-team-market.js') left.push(f + ': ' + m[0].slice(0, 90));
  }
  ok(left.filter(x => !/^04-i18n/.test(x)).length === 0, 'and no sentence sends anybody to a place by its old name', left.slice(0, 6));
}

section('A152: a deck or a test revised in the chat is the next version of the same one');
{
  const deck = (cards) => '```flashcards\n' + JSON.stringify({ title: 'Verbs', cards: cards.map(([front, back]) => ({ front, back })) }) + '\n```';
  const r = await page.evaluate(async ([a, b, other]) => {
    const keep = [S.convs, S.cur]; S.convs = [{ id: 'dk', title: 't', msgs: [{ r: 'u', c: 'cards' }, { r: 'a', c: a }] }]; S.cur = 'dk'; setTab('chat'); renderChatMsgs();
    const wait = async (n) => { for (let i = 0; i < 80 && document.querySelectorAll('#cm .fc .fc-card').length < n; i++) await new Promise(x => setTimeout(x, 100)); return [...document.querySelectorAll('#cm .fc')]; };
    const by = (n, t) => [...n.querySelectorAll('button')].find(x => x.textContent === t), out = {};
    let d = await wait(1); out.alone = /Version/.test(d[0].textContent); by(d[0], 'Got it').click(); by(d[0], 'Revise').click(); out.ask = document.getElementById('mta').value; document.getElementById('mta').value = '';
    S.convs[0].msgs.push({ r: 'u', c: 'one more' }, { r: 'a', c: b }, { r: 'a', c: other }); renderChatMsgs(); d = await wait(3);
    out.v = d.map(x => (x.querySelector('.pc-ver') || {}).textContent || ''); out.note = d[1].textContent.includes('1 cards you already knew'); out.first = d[1].querySelector('.fc-text').textContent; out.known = document.querySelectorAll('#cm .fc')[1].querySelector('.pc-ver button').disabled;
    d[1].querySelector('.pc-ver button').click(); out.back = d[0].contains(document.activeElement); [S.convs, S.cur] = keep; return out;
  }, [deck([['eat', 'comer'], ['go', 'ir']]), deck([['eat', 'comer'], ['go', 'ir'], ['see', 'ver']]), deck([['x', 'y']]).replace('Verbs', 'Nouns')]);
  ok(!r.alone && r.v[0].endsWith('Version 1 of 2') && r.v[1].endsWith('Version 2 of 2') && r.v[2] === '', 'two decks of one title are versions 1 and 2; a different one is not', r);
  ok(r.note && r.first === 'go', 'a card already known stays known, and the ones to learn come first', r);
  ok(/^Revise “Verbs” \(keep the same title\): $/.test(r.ask) && r.back, 'Revise starts the request, and the arrow goes to the version before', r);
}

section('A161: a table revised by an answer keeps its formulas, your place and your own edits');
{
  const open = async (rows, reply) => page.evaluate(async ([rows, reply]) => {
    openSheetEditor(rows, 's.csv'); for (let i = 0; i < 80 && !document.querySelector('#sh-scroll .sh-cell'); i++) await new Promise(x => setTimeout(x, 100));
    window._aiBackendReady = () => true; window.aiComplete = async () => 'Done:\n```csv\n' + reply + '\n```'; document.getElementById('sheet-inp').value = 'change it';
  }, [rows, reply]);
  const go = async () => { await page.click('#sheet-ask'); await page.waitForSelector('#sh-apply'); };
  const cell = (c, r) => page.evaluate(([c, r]) => { const e = document.querySelector('.sh-cell[data-c="' + c + '"][data-r="' + r + '"]'); const f = document.activeElement; e.focus(); const raw = e.textContent; if (f && f.isConnected) f.focus(); else e.blur(); return raw; }, [c, r]);
  const T1 = [['Item', 'Price', 'Qty', 'Total'], ['Pens', '2', '3', '=B2*C2'], ['Ink', '5', '7', '=B3*C3'], ['Sum', '', '', '=SUM(D2:D3)']];
  await open(T1, 'Item,Price,Qty,Total\nPens,4,3,12\nInk,5,7,35\nSum,,,47');
  await page.focus('.sh-cell[data-c="2"][data-r="2"]'); await go();
  const said = await page.evaluate(() => document.getElementById('sheet-res').textContent);
  await page.click('#sh-apply'); await page.waitForTimeout(100);
  const at = await page.evaluate(() => ({ c: document.activeElement.dataset.c, r: document.activeElement.dataset.r, bar: document.getElementById('sh-fbar').textContent }));
  ok(at.c === '2' && at.r === '2' && /^C3 7$/.test(at.bar), 'the cell you were on is still the cell you are on', at);
  const f1 = [await cell(1, 1), await cell(3, 1), await cell(3, 3)];
  ok(f1.join('|') === '4|=B2*C2|=SUM(D2:D3)' && /Formulas kept: 3\./.test(said), 'the price changed and all three formulas are still formulas', { f1, said });
  await open(T1.slice(0, 3), 'Item,Price,Qty,Total\nClips,1,1,1\nPens,2,3,6\nInk,5,7,35'); await go(); await page.click('#sh-apply'); await page.waitForTimeout(100);
  const f2 = [await cell(3, 1), await cell(3, 2), await cell(3, 3)];
  ok(f2.join('|') === '1|=B3*C3|=B4*C4', 'a row added above moves each row’s own formula with its row', f2);
  await open(T1, 'Item,Price,Qty,Total\nPens,2,3,6\nSum,,,6'); await go();
  const warn = await page.evaluate(() => document.getElementById('sheet-res').textContent);
  ok(/Formulas that become plain values: 2\./.test(warn), 'and what cannot be kept is counted before Apply, not discovered after', warn);
  await page.evaluate(() => { const e = document.querySelector('.sh-cell[data-c="1"][data-r="1"]'); e.focus(); e.textContent = '99'; e.blur(); });
  await page.click('#sh-apply'); const mine = await cell(1, 1);
  ok(mine === '99' && /changed since you asked/.test(await page.evaluate(() => document.getElementById('sheet-res').textContent)), 'typing after asking is never overwritten by the answer', mine);
}

section('A200: every dialog is one shape in one of four sizes, with a title, readable words and its actions inside');
{
  const measure = () => page.evaluate(async () => {
    const out = [], sizes = ['sm', 'md', 'lg', 'xl'].map(k => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dlg-' + k)));
    const open = { terms: () => openTerms(), prompt: () => createPromptModal(), project: () => createWorkspaceModal(), reset: () => openForgot('a@b.co'), signin: () => openAuth('login'), confirm: () => { showConfirmAsync('Remove this?\n\nIt is gone from every chat.'); }, compare: () => openPlanCompare('pro'), del: () => _confirmDeleteAccount(), hunt: () => openWhatsNew() };
    for (const [n, f] of Object.entries(open)) {
      closeOvr(); f(); const o = document.getElementById('ovr'), q = ':is(.ob,.share-modal,.ml-modal,.tp-modal,.rw-modal,.wn-modal,.cp-modal,.pc-modal,.upg-modal)';
      for (let i = 0; i < 40 && !o.querySelector(q); i++) await new Promise(x => setTimeout(x, 100)); await new Promise(x => setTimeout(x, 150));
      const d = o.querySelector(q); if (!d) { out.push({ n, none: 1 }); continue; }
      await Promise.all(d.getAnimations({ subtree: false }).map(a => a.finished.catch(() => {})));
      const h = d.querySelector('h1,h2,.share-title,.wn-title'), r = d.getBoundingClientRect(), x = [...d.querySelectorAll('button')].find(b => /close|×|✕|✖/i.test((b.getAttribute('aria-label') || '') + b.textContent)), hr = document.createRange(); if (h) hr.selectNodeContents(h);
      const a = h && hr.getBoundingClientRect(), b = x && x.getBoundingClientRect();
      out.push({ n, w: Math.round(r.width), fits: sizes.some(z => Math.abs(z - r.width) <= 2) || r.width >= innerWidth - 40, round: getComputedStyle(d).borderTopLeftRadius, title: h ? getComputedStyle(h).fontSize : '', hit: !!(a && b && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom),
        out: [...d.querySelectorAll('.btn')].filter(e => e.getClientRects().length && (e.getBoundingClientRect().right > r.right + 1 || e.getBoundingClientRect().left < r.left - 1)).length, side: document.documentElement.scrollWidth > innerWidth });
    }
    closeOvr(); return out;
  });
  const wide = await measure(); await page.setViewportSize({ width: 390, height: 844 }); const phone = await measure(); await page.setViewportSize({ width: 1280, height: 860 });
  ok(wide.length === 9 && wide.every(x => !x.none && x.fits), 'nine dialogs, each exactly small, medium, large or extra large', wide.map(x => x.n + ':' + x.w));
  ok(new Set(wide.map(x => x.round)).size === 1 && new Set(wide.map(x => x.title)).size === 1, 'with one corner and one title size', wide.map(x => [x.n, x.round, x.title].join(' ')));
  ok([...wide, ...phone].every(x => !x.hit && !x.out && !x.side), 'the title clears the close button and no button leaves the panel, on a phone too', [...wide, ...phone].filter(x => x.hit || x.out || x.side));
}

section('A158, A159, A160: a chart has one thing that stands out, says its period and source, thins its labels on a phone, and exports the numbers it shows');
{
  const show = (specs) => page.evaluate(async (specs) => {
    const keep = [S.convs, S.cur]; S.convs = [{ id: 'ch', title: 't', msgs: [{ r: 'u', c: 'x' }, { r: 'a', c: specs.map(s => '```chart\n' + JSON.stringify(s) + '\n```').join('\n\n') }] }]; S.cur = 'ch'; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 80 && document.querySelectorAll('#cm .cht svg.cht-svg').length < specs.length; i++) await new Promise(x => setTimeout(x, 100));
    window.__ch = keep; return [...document.querySelectorAll('#cm .cht')].length;
  }, specs);
  const one = { type: 'bar', title: 'Sales', unit: 'USD', period: '2026', source: 'Company data', highlight: 'Q3', data: ['Q1', 'Q2', 'Q3', 'Q4'].map((label, i) => ({ label, value: [120, 90, 240, 100.5][i] })) };
  const many = { type: 'line', title: 'Two', labels: ['a', 'b'], highlight: 'This year', series: [{ name: 'Last year', values: [1, 2] }, { name: 'This year', values: [2, 4] }] };
  await show([one, many, { ...one, title: 'Plain', highlight: 'nothing by this name' }]);
  const r = await page.evaluate(async () => {
    const c = [...document.querySelectorAll('#cm .cht')], fills = [...c[0].querySelectorAll('rect[data-i]')].map(e => e.getAttribute('fill')), plain = [...c[2].querySelectorAll('rect[data-i]')].map(e => e.getAttribute('fill'));
    const op = [...c[1].querySelectorAll('[data-s]')].map(e => e.getAttribute('data-s') + ':' + (e.getAttribute('opacity') || '1'));
    let csv = ''; const mk = URL.createObjectURL; const got = new Promise(ok => { URL.createObjectURL = (b) => { if (/csv/.test(b.type)) b.text().then(ok); return mk.call(URL, b); }; });
    const btn = t => [...c[0].querySelectorAll('button')].find(b => b.textContent === t); btn('Download CSV').click(); csv = await got; URL.createObjectURL = mk; btn('Show the numbers').click();
    const marks = [...c[0].querySelectorAll('rect[data-i] title')].map(e => e.textContent), table = [...c[0].querySelectorAll('.cht-table tr')].slice(1).map(t => [...t.children].map(x => x.textContent).join('=')); 
    return { fills, plain: new Set(plain).size, op, notes: [...c[0].querySelectorAll('.cht-src')].map(e => e.textContent), marks, table, csv: csv.replace('\uFEFF', '').split('\r\n').slice(1), grid: c[0].querySelectorAll('svg line').length };
  });
  ok(r.fills[2] !== r.fills[0] && r.fills[0] === r.fills[1] && r.fills[1] === r.fills[3] && r.plain === 1, 'the bar the answer is about keeps the colour, the rest step back, and a wrong name changes nothing', r.fills);
  ok(r.op.every(x => x === '1:1' || x === '0:.35') && r.op.includes('0:.35') && r.op.includes('1:1'), 'the same for one series among several', r.op);
  ok(r.notes.includes('2026 · in USD') && r.notes.some(n => /^Source: Company data$/.test(n)), 'its period, unit and source are under it', r.notes);
  const v = ['120', '90', '240', '100.5'];
  ok(v.every((x, i) => r.marks[i].includes(x) && r.table[i].includes(x) && r.csv[i].endsWith(',' + x)), 'the label, the keys, the table and the CSV give the same four numbers', { marks: r.marks, table: r.table, csv: r.csv });
  await page.setViewportSize({ width: 390, height: 844 });
  await show([{ type: 'line', title: 'Days', data: Array.from({ length: 60 }, (_, i) => ({ label: 'Day ' + (i + 1), value: i % 9 })) }]);
  const ph = await page.evaluate(() => { const c = document.querySelector('#cm .cht'), t = [...c.querySelectorAll('svg text')].filter(e => /^Day/.test(e.textContent)).map(e => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    let hit = 0; for (let i = 1; i < t.length; i++) if (t[i].left < t[i - 1].right) hit++; [S.convs, S.cur] = window.__ch; return { n: t.length, hit, marks: c.querySelectorAll('[data-i]').length, side: c.scrollWidth > c.clientWidth + 1 }; });
  await page.setViewportSize({ width: 1280, height: 860 });
  ok(ph.n >= 3 && ph.n <= 10 && ph.hit === 0 && ph.marks === 60 && !ph.side, 'on a phone sixty days show a few dates that never touch, with all sixty still readable', ph);
}

section('A166, A167: editing a schedule keeps its days and its time zone, and each running state has its own word and shape');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro'); S.plan = 'pro'; setTab('crew'); for (let i = 0; i < 100 && !document.querySelector('#cj-grid .cj-card'); i++) await new Promise(x => setTimeout(x, 100));
    const out = {}, all = _cwJobs(), j = all[0], was = [j.on, j.autoId], real = _autoApi; let sent = null;
    _AUTOS.push({ id: 'zz', sched: { cad: 'weekly', days: [1, 3, 5], hour: 7, minute: 30, tz: 'Asia/Tokyo' } }); j.on = true; j.autoId = 'zz'; _cwSaveJobs(all); _autoApi = async (p, b) => { if (p === '/auto/update') sent = b; return { ok: true, items: _AUTOS, results: _AUTO_RESULTS }; };
    cwPeek(j.id); for (let i = 0; i < 40 && !document.getElementById('cwp-days'); i++) await new Promise(x => setTimeout(x, 100));
    out.day = [...document.querySelectorAll('#cwp-days [aria-pressed="true"] span')].map(e => e.textContent.trim()).join(', '); out.tz = (document.querySelector('.cwp-tz') || {}).textContent; out.label = _cjWhenLabel(_cwJobWhen(j));
    const t = document.getElementById('cwp-time'); t.value = '09:15'; t.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('cwp-save').click(); for (let i = 0; i < 40 && document.getElementById('cwp-bg'); i++) await new Promise(x => setTimeout(x, 50)); out.sent = sent && { days: sent.sched.days, tz: sent.sched.tz, h: sent.sched.hour, m: sent.sched.minute, top: sent.tz };
    [j.on, j.autoId] = was; _cwSaveJobs(all); _autoApi = real; _AUTOS.splice(_AUTOS.findIndex(x => x.id === 'zz'), 1); closeOvr();
    const now = Date.now(), keepR = _AUTO_RESULTS.slice(); _AUTO_RESULTS.splice(0, _AUTO_RESULTS.length, { id: 'r1', detail: 'Failed one', at: now - 1000, kind: 'failed' }, { id: 'r2', detail: 'Done one', at: now - 2000, outcome: 'in-app' }, { id: 'r3', detail: 'Another one', at: now - 3000, outcome: 'waiting' });
    _bgQueue.tasks.push({ id: 'q1', title: 'Queued one', status: 'queued' }, { id: 'q2', title: 'Running one', status: 'running', progress: 30 }); _AUTOS.push({ id: 'aw', detail: 'Second step', waiting: true, active: true, repeat: 'once' });
    store('amv_cw_approvals', [{ id: 'ap9', title: 'Asking one', actionType: 'send', destination: 'sam@x.com', result: { type: 'doc', body: 'Hello' } }]);
    _AUTOS.push({ id: 'nx', detail: 'Needing one', active: true, repeat: 'daily', next: now + 9e6, willNeed: [{ id: 'mail', needs: 'Email', where: 'Connections' }] });
    const d = document.createElement('div'), fl = _crewFlow(); d.innerHTML = _crewNeedsHTML(fl) + _crewNowHTML(fl); out.ask = !!d.querySelector('.apv-card[data-apv-id="ap9"]');
    out.rows = [...d.querySelectorAll('.crw-row')].map(e => [e.dataset.st, e.querySelector('.crw-t').textContent.trim(), e.querySelector('.crw-s').textContent.replace(/\s+/g, ' ').trim(), e.querySelector('.crw-ic').innerHTML]);
    store('amv_cw_approvals', []); _AUTOS.splice(_AUTOS.findIndex(x => x.id === 'nx'), 1);
    _AUTO_RESULTS.splice(0, _AUTO_RESULTS.length, ...keepR); _bgQueue.tasks = _bgQueue.tasks.filter(x => !/^q[12]$/.test(x.id)); _AUTOS.splice(_AUTOS.findIndex(x => x.id === 'aw'), 1); saveStr('amv_plan', 'free'); S.plan = 'free'; return out;
  });
  ok(r.day === 'Mon, Wed, Fri' && /^Every Monday, Wednesday,? and Friday at 7:30/.test(r.label) && r.sent && r.sent.days.join() === '1,3,5' && r.sent.h === 9 && r.sent.m === 15, 'three days stay three days when only the time is changed', r);
  ok(r.sent && r.sent.tz === 'Asia/Tokyo' && r.sent.top === 'Asia/Tokyo' && /Asia\/Tokyo/.test(r.tz || ''), 'and the job stays in the time zone it was set up in, which is named', { sent: r.sent, tz: r.tz });
  const st = {}; r.rows.forEach(x => { st[x[0]] = st[x[0]] || x; });
  ok(['run', 'queue', 'ask', 'fail', 'done'].every(k => st[k]) && new Set(['run', 'queue', 'ask', 'fail', 'done'].map(k => st[k][3])).size === 5 && r.ask && /^It cannot run yet\. It needs: Email/.test(st.ask[2]) && /^Did not complete/.test(st.fail[2]) && r.rows.some(x => x[1] === 'Queued one' && x[0] === 'queue' && x[2] === 'Waiting to start.') && /^Working…/.test(st.run[2]) && /(ago|just now)$/.test(st.done[2]), 'running, queued, waiting for you, failed and done are five words and five shapes, and a draft that waits is a card of its own', { ask: r.ask, rows: r.rows.map(x => x.slice(0, 3)) });
  ok(!r.rows.some(x => x[1] === 'Another one'), 'a run whose draft waits is not said a second time beside it', r.rows.map(x => x[1]));
  /* A step that waits for the one before it is not waiting for a yes (Dec 22). */
  const step = r.rows.find(x => x[1] === 'Second step');
  ok(step && step[0] === 'queue' && step[2] === 'Waits for the step before it to finish', 'a later step waits for the step before it, not for the person', step && step.slice(0, 3));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold-3') > 0) process.exitCode = 1;
done();

/* THE DESIGN AUDIT'S ROWS HOLD, PART TWO (Build 26 audit, Dec 21 onward).

   The first file grew to 125 checks and four minutes a run, which made every
   row's pass-break-pass cycle cost a quarter of an hour. New rows go here,
   one browser for the lot, so the cycle is seconds. Same rule as the first:
   each section asserts what its row says, and each was seen to fail with the
   fix taken out. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';
import { readFileSync } from 'node:fs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, tab: 'crew', user: { name: 'Ana', email: 'ana@example.com', ini: 'A' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A172: one run is stopped from its card; the request ends and its schedule is left alone');
{
  const r = await page.evaluate(async () => {
    window.__aborted = 0; saveStr('amv_plan', 'pro');   // Crew is a paid plan's; Free sees the locked page
    const realReady = window._aiBackendReady, realAi = window.aiComplete;
    window._aiBackendReady = () => true;
    window.aiComplete = (p, s, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => { window.__aborted++; rej(new Error('aborted')); }); setTimeout(() => res('a whole answer'), 60000); });
    _bgQueue.tasks.push({ id: 'bg1', title: 'Weekly market note', status: 'queued', prompt: 'x' }, { id: 'bg2', title: 'Second note', status: 'queued', prompt: 'y' });
    _bgRunNext(); await new Promise(x => setTimeout(x, 100));
    renderCrewView();
    for (let i = 0; i < 80 && !document.querySelector('[data-dact="_bgStop"][data-darg="bg2"]'); i++) { await new Promise(x => setTimeout(x, 100)); if (i % 10 === 9) renderCrewView(); }
    const stops = [...document.querySelectorAll('[data-dact="_bgStop"]')].map(b => b.getAttribute('aria-label'));
    let said = ''; const realToast = window.toast; window.toast = (m) => { said = m; };
    document.querySelector('[data-dact="_bgStop"][data-darg="bg1"]')?.click();
    await new Promise(x => setTimeout(x, 300));
    const one = _bgQueue.tasks.find(t => t.id === 'bg1');
    document.querySelector('[data-dact="_bgStop"][data-darg="bg2"]')?.click();
    const two = _bgQueue.tasks.find(t => t.id === 'bg2');
    window.toast = realToast; window._aiBackendReady = realReady; window.aiComplete = realAi;
    _bgQueue.tasks = _bgQueue.tasks.filter(t => !/^bg\d$/.test(t.id)); saveStr('amv_plan', 'free');
    return { stops, said, one: { status: one.status, result: one.result }, two: two.status, aborted: window.__aborted };
  });
  ok(r.stops.includes('Stop Weekly market note') && r.stops.includes('Stop Second note'), 'a running and a waiting task each offer Stop, named for the task', r.stops);
  ok(r.one.status === 'stopped' && r.one.result == null && r.aborted === 1, 'Stop cancels the running request and keeps nothing it was writing', r);
  ok(r.two === 'stopped', 'and a waiting one is stopped before it starts', r.two);
  ok(/schedule, if it has one, is unchanged/.test(r.said), 'and it says the schedule is untouched', r.said);
}

section('A197: two-step sign-in keeps app codes and recovery codes apart, and has a way out when both are gone');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_support_email', 'help@amv.test');
    _askForMfa({}, 'ana@example.com'); await new Promise(x => setTimeout(x, 200));
    const sub = () => document.getElementById('mf-sub').textContent;
    const out = { app: sub() };
    document.getElementById('mf-rec').click(); out.rec = sub(); out.toggle = document.getElementById('mf-rec').textContent;
    const lost = document.querySelector('.mf-lost'); out.lost = lost ? lost.textContent : '';
    const mail = [...document.querySelectorAll('#ovr a[href^="mailto:"]')].map(a => a.getAttribute('href'));
    out.mail = mail[0] || ''; out.signup = /sign ?up|create (an|your) account/i.test(document.getElementById('ovr').textContent);
    try { closeOvr(); } catch (e) {} saveStr('amv_support_email', '');
    return out;
  });
  ok(/authenticator app/.test(r.app) && /recovery codes you saved\. Each works once/.test(r.rec) && r.toggle === 'Use the authenticator app instead', 'one kind of code at a time, each named, with a switch between them', r);
  ok(/Lost your phone and your recovery codes\?/.test(r.lost) && /^mailto:help@amv\.test/.test(r.mail), 'losing both leads to support, said to be checked first', { lost: r.lost, mail: r.mail });
  ok(!r.signup, 'and nothing sends the person back to sign up', r.signup);
}

section('A148: a copied answer keeps its headings, bold and lists when pasted');
{
  const r = await page.evaluate(async () => {
    const got = {}; const realW = navigator.clipboard.write;
    navigator.clipboard.write = async (items) => { for (const t of items[0].types) got[t] = await (await items[0].getType(t)).text(); };
    const c = newConvObj('Copy'); c.msgs = [{ r: 'u', c: 'Plan' }, { r: 'a', c: '## Weekly plan\n\n**Monday**: run\n\n- one\n- two', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); await new Promise(x => setTimeout(x, 300));
    const rows = [...document.querySelectorAll('#cm .mr')]; const b = rows[rows.length - 1].querySelector('[data-action="copy-a"]');
    if (b) b.click(); await new Promise(x => setTimeout(x, 300));
    navigator.clipboard.write = realW;
    return { button: !!b, plain: got['text/plain'] || '', html: got['text/html'] || '' };
  });
  ok(r.button && /^## Weekly plan/.test(r.plain), 'the plain version is the text as written', r.plain.slice(0, 40));
  ok(/<h\d[^>]*>Weekly plan<\/h\d>/.test(r.html) && /<strong>Monday<\/strong>/.test(r.html) && /<li>one<\/li>/.test(r.html), 'and the formatted version carries a real heading, bold and a list', r.html.slice(0, 200));
}

section('A179: the command palette finds chats and projects too, each labelled with what it is');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('Budget for the trip'); c.msgs = [{ r: 'u', c: 'budget' }]; S.convs.unshift(c); renderHist();
    setTab('chat'); openCommandPalette(); await new Promise(x => setTimeout(x, 100));
    const inp = document.getElementById('cmdk-inp'); inp.value = 'Budget for'; inp.dispatchEvent(new Event('input'));
    await new Promise(x => setTimeout(x, 100));
    const items = [...document.querySelectorAll('#cmdk-results .cmdk-item')].map(b => b.querySelector('.cmdk-item-label').textContent + ' | ' + b.querySelector('.cmdk-item-group').textContent);
    const settings = (() => { inp.value = 'Billing'; inp.dispatchEvent(new Event('input')); return [...document.querySelectorAll('#cmdk-results .cmdk-item-group')].map(g => g.textContent); })();
    inp.value = 'Budget for'; inp.dispatchEvent(new Event('input')); document.querySelector('#cmdk-results .cmdk-item')?.click();
    await new Promise(x => setTimeout(x, 200));
    const opened = S.cur === c.id;
    openCommandPalette(); const i2 = document.getElementById('cmdk-inp'); i2.value = 'zzqx'; i2.dispatchEvent(new Event('input'));
    const none = document.querySelector('#cmdk-results .cmdk-empty')?.textContent || ''; closeCommandPalette();
    return { items, settings, opened, none };
  });
  ok(r.items.includes('Budget for the trip | Chat'), 'typing a chat’s name finds it, labelled Chat', r.items);
  ok(r.settings.includes('Settings'), 'commands keep their own labels beside it', r.settings);
  ok(r.opened, 'and choosing it opens that chat', r.opened);
  ok(r.none === 'Nothing matches “zzqx”', 'with nothing found it says so plainly', r.none);
}

section('A142: a source opens the exact page it came from and says whose it is and when');
{
  const r = await page.evaluate(async () => {
    const url = 'https://www.example.org/report/2026/rents?id=7';
    const c = newConvObj('Sources'); c.msgs = [{ r: 'u', c: 'rents?' }, { r: 'a', c: 'Rents rose 4% this year.', model: S.model,
      cites: [{ url, title: 'Rent report 2026', cited_text: 'Rents rose 4%', age: 'March 3, 2026' }] }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); await new Promise(x => setTimeout(x, 300));
    const card = document.querySelector('#cm .cite-card');
    return { href: card && card.querySelector('a.cite-t') ? card.querySelector('a.cite-t').getAttribute('href') : '', meta: card ? (card.querySelector('.cite-host') || {}).textContent : '' };
  });
  ok(r.href === 'https://www.example.org/report/2026/rents?id=7', 'the link is the cited page itself, not its site', r.href);
  ok(r.meta === 'example.org · March 3, 2026', 'and the card names the site and the date the search gave', r.meta);
}

section('A213: an import says what it read, what is already here and what it could not read');
{
  const chat = (id, name) => ({ uuid: id, name, created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-02T10:00:00Z',
    chat_messages: [{ sender: 'human', text: 'Hello ' + name, created_at: '2026-11-01T10:00:00Z' }, { sender: 'assistant', text: 'Hi', created_at: '2026-11-01T10:00:05Z' }] });
  const data = [chat('u1', 'Garden plan'), chat('u2', 'Tax notes'), { uuid: 'u3', name: 'Broken', chat_messages: [] }];
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} openHistoryImport(); });
  await page.waitForSelector('#hi-file', { state: 'attached', timeout: 8000 });
  await page.setInputFiles('#hi-file', { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.waitForSelector('#hi-notes', { timeout: 8000 });
  const r = await page.evaluate(() => ({ big: document.querySelector('.hi-big').textContent, notes: [...document.querySelectorAll('#hi-notes li')].map(l => l.textContent) }));
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} });
  ok(r.big === '2 chats ready to bring in' && r.notes.includes('Found 2 chats.'), 'the readable ones are counted and ready', r);
  ok(r.notes.includes('1 could not be read - empty, or in a shape AMV does not know - and are not brought in.'), 'and the one it could not read is named as such, not dropped', r.notes);
}

section('A211: sharing shows what it exposes and to whom before any link exists');
{
  const r = await page.evaluate(async () => {
    let made = 0; const real = window._createHostedShare; window._createHostedShare = async () => { made++; return null; };
    const c = newConvObj('Trip'); c.msgs = [{ r: 'u', c: 'Plan a week in Lisbon for two' }, { r: 'a', c: 'Day one…' }, { r: 'u', c: 'cheaper?' }, { r: 'a', c: 'Sure…' }];
    S.convs.unshift(c); S.cur = c.id; _openShareModal(c); await new Promise(x => setTimeout(x, 150));
    const before = { made, text: document.getElementById('ovr').textContent.replace(/\s+/g, ' '), link: !!document.getElementById('share-link') };
    document.getElementById('share-cancel')?.click(); await new Promise(x => setTimeout(x, 100));
    const cancelled = { made, open: document.getElementById('ovr').classList.contains('on') };
    _openShareModal(c); document.getElementById('share-make')?.click(); await new Promise(x => setTimeout(x, 300));
    const after = { made, link: !!document.getElementById('share-link') };
    try { closeOvr(); } catch (e) {} window._createHostedShare = real;
    return { before, cancelled, after };
  });
  ok(/Anyone with the link will be able to read all 4 messages in this conversation, starting with “Plan a week in Lisbon for two”/.test(r.before.text) && r.before.made === 0 && !r.before.link, 'it says who can read how much, and nothing is made yet', r.before);
  ok(r.cancelled.made === 0 && !r.cancelled.open, 'Cancel closes it with nothing made', r.cancelled);
  ok(r.after.made === 1 && r.after.link, 'Create link makes it, once', r.after);
}

section('A017, A018: connections share one round mark with a named stand-in, and line up with their neighbours');
{
  await offerOnPage(page, '*', true);
  await page.evaluate(() => setTab('integrations'));
  await page.waitForFunction(() => document.querySelectorAll('#int-catalog .cnl-row').length > 40, null, { timeout: 15000 });
  const r = await page.evaluate(() => [...document.querySelectorAll('#int-catalog .cnl-row')].slice(0, 40).map(c => {
    const ic = c.querySelector('.int-mono'), q = ic.getBoundingClientRect(), t = c.querySelector('.cnl-name'), cr = c.getBoundingClientRect(), g = c.querySelector('.cnl-go').getBoundingClientRect();
    return { name: t.textContent.trim(), even: Math.abs(q.width - q.height) < 0.5, round: getComputedStyle(ic).borderTopLeftRadius === '50%', stand: ic.textContent.trim().length === 1, top: Math.round(t.getBoundingClientRect().top - cr.top), mark: Math.round(q.top - cr.top), right: Math.round(cr.right - g.right) };
  }));
  ok(r.every(c => c.even && c.round && c.stand), 'every mark is round and shows the service’s initial', r.filter(c => !c.even || !c.round || !c.stand).slice(0, 4));
  ok(new Set(r.map(c => c.top)).size === 1 && new Set(r.map(c => c.mark)).size === 1, 'every name and every mark stands at the same height in its box, whatever the line under it', r.map(c => c.name + ':' + c.top + ':' + c.mark).slice(0, 14));
  ok(new Set(r.map(c => c.right)).size === 1, 'and every button at the same distance from the edge', [...new Set(r.map(c => c.right))]);
  await page.evaluate(() => setTab('chat'));
}

section('A185: Account keeps personal settings, the workspace and developer tools apart');
{
  const r = await page.evaluate(async () => {
    goSettings('account'); for (let i = 0; i < 40 && ![...document.querySelectorAll('h2')].some(h => h.offsetParent && /^Team$/.test(h.textContent.trim())); i++) await new Promise(x => setTimeout(x, 100));
    const acc = [...document.querySelectorAll('h2')].filter(h => h.offsetParent).map(h => h.textContent.trim());
    goSettings('integrations'); await new Promise(x => setTimeout(x, 1000));
    const dev = document.body.textContent;
    setTab('chat');
    return { acc, devKeys: /API keys/.test(dev) };
  });
  const i = (n) => r.acc.indexOf(n);
  ok(i('Account') === 0 && i('Team') > 0 && i('Invite') > i('Team') && i('About AMV.AI') > i('Projects'), 'your own settings first, then the workspace (Team, Invite, Projects) under its own headings, then About', r.acc);
  ok(!r.acc.some(h => /API|developer/i.test(h)) && r.devKeys, 'and developer tools live under Connections, not in Account', r);
}

section('A171: a job that is missing an account says so on its own card, with Connect right there');
{
  const r = await page.evaluate(() => {
    const j = { id: 'job-x', title: 'Morning inbox digest', desc: 'Reads your mail', cat: 'mail', needs: 'Email', on: true };
    const real = window._cwNeedsMissing; window._cwNeedsMissing = () => ['Email'];
    const box = document.createElement('div'); box.innerHTML = _cwJobCard(j); document.body.appendChild(box);
    const miss = box.querySelector('.cw-job-miss'), fix = box.querySelector('.cw-job-fix');
    const out = { miss: miss ? miss.textContent.replace(/\s+/g, ' ').trim() : '', act: fix ? fix.dataset.dact + ':' + fix.dataset.darg : '' };
    box.remove(); window._cwNeedsMissing = real; return out;
  });
  ok(/^Cannot run yet 1 thing: Email\.|^Cannot run yet .*Email/.test(r.miss), 'the card says what it is waiting for', r.miss);
  ok(r.act === 'cwConnect:job-x', 'and Connect on that card connects for that job', r.act);
}

section('A170: a run shows what its job is set up to use, and one way to try again');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro');
    /* _AUTO_RESULTS is a script binding, not a window property: fill the real list. */
    const keepR = _AUTO_RESULTS.slice(); const st = _mcState();
    _AUTO_RESULTS.splice(0, _AUTO_RESULTS.length, { id: 'r1', autoId: 'a1', detail: 'Summarise my unread mail', at: Date.now() - 3600e3, kind: 'failed', outcome: 'failed', out: 'Gmail refused the request.' });
    const realState = window._mcState; window._mcState = () => Object.assign({}, st, { server: [{ id: 'a1', needs: 'Email', mailName: 'Gmail' }] });
    let sent = ''; const realSend = window.sendMsg; window.sendMsg = (o) => { sent = (o && o._text) || ''; };
    for (let i = 0; i < 60 && !document.querySelector('.crew-run'); i++) { if (i % 10 === 0) crewOpenRun('r1'); await new Promise(x => setTimeout(x, 100)); }
    const uses = (document.querySelector('.crew-run-uses') || {}).textContent || '';
    const retry = document.querySelector('[data-dact="crewRetryInChat"]');
    if (retry) retry.click(); await new Promise(x => setTimeout(x, 200));
    window.sendMsg = realSend; window._mcState = realState; _AUTO_RESULTS.splice(0, _AUTO_RESULTS.length, ...keepR); saveStr('amv_plan', 'free');
    return { uses, retry: !!retry, sent, tab: S.tab };
  });
  ok(r.uses === 'Uses: Gmail', 'the run names the account its job is set up to use', r.uses);
  ok(r.retry && r.sent === 'Summarise my unread mail' && r.tab === 'chat', 'and a failed run can be tried again now, in chat', r);
}

section('A176: every Settings entry in search names a section that exists, and where inside it');
{
  const r = await page.evaluate(() => {
    const names = USER_SET_SECTIONS.map(x => x.label).concat(['Spending']);
    return _paletteCommands().filter(c => /^Settings: /.test(c.label)).map(c => ({ label: c.label, ok: names.includes(c.label.slice(10).split(' - ')[0]) }));
  });
  ok(r.length >= 8 && r.every(x => x.ok), 'no entry names a section that was merged away', r.filter(x => !x.ok));
}

section('A108, A109: a plan card leads with price, who it is for, the button and three differences, level with its neighbours');
{
  const read = () => page.evaluate(async () => {
    saveStr('amv_plan', 'free'); S.plan = 'free'; setTab('plans');
    for (let i = 0; i < 60 && !document.querySelector('.pl2-card'); i++) await new Promise(x => setTimeout(x, 100));
    const cards = [...document.querySelectorAll('.pl2-card')];
    const top = q => cards.map(c => Math.round(c.querySelector(q).getBoundingClientRect().top));
    const spread = q => { const t = top(q); return Math.max(...t) - Math.min(...t); };
    return { n: cards.length, order: cards.map(c => ['.pl2-name', '.pl2-price', '.pl2-line', '.pl2-cta', '.pl2-has'].every((q, i, a) => !i || !!(c.querySelector(a[i - 1]).compareDocumentPosition(c.querySelector(q)) & 4))),
      three: cards.map(c => c.querySelectorAll('.pl2-has > .pl2-feats > li').length), rest: cards.map(c => { const d = c.querySelector('.pl2-rest'); return !!d && !d.open && d.querySelectorAll('li').length > 0; }),
      line: cards.every(c => c.querySelector('.pl2-line').textContent.trim()), spread: { name: spread('.pl2-name'), price: spread('.pl2-price'), cta: spread('.pl2-cta') } };
  });
  const r = await read();
  ok(r.n === 4 && r.order.every(Boolean) && r.line, 'name, price, who it is for, button, then what it has', r);
  ok(r.three.every(n => n === 3) && r.rest.every(Boolean), 'three differences on every card, the rest closed behind one line', { three: r.three, rest: r.rest });
  const long = await page.evaluate(async () => {
    /* A translation that runs to two lines on ONE card only. */
    const c = document.querySelectorAll('.pl2-card')[1];
    c.querySelector('.pl2-tag').textContent = 'Ein sehr langes Etikett in einer anderen Sprache'; c.querySelector('.pl2-line').textContent = 'wort '.repeat(30);
    const at = q => { const t = [...document.querySelectorAll('.pl2-card ' + q)].map(e => Math.round(e.getBoundingClientRect().top)); return Math.max(...t) - Math.min(...t); };
    return { price: at('.pl2-price'), cta: at('.pl2-cta') };
  });
  ok([r.spread.name, r.spread.price, r.spread.cta, long.price, long.cta].every(d => d <= 1), 'names, prices and buttons stay level, a long translation included', { ...r.spread, long });
}

section('A110, A111: the comparison is two plans at a time on a phone, and each button says which plan and what it opens');
{
  const wide = await page.evaluate(async () => {
    openPlanCompare('free'); await new Promise(x => setTimeout(x, 400));
    const o = document.getElementById('ovr');
    const vis = [...o.querySelectorAll('thead th[data-p]')].filter(t => t.offsetParent).map(t => t.dataset.p);
    return { vis, tags: [...o.querySelectorAll('thead th')].map(t => t.textContent), says: [...o.querySelectorAll('[data-pcgo]')].map(b => b.getAttribute('aria-label')),
      mine: o.querySelector('.pc-cta td[data-p="free"] button').disabled, line: o.querySelector('.pc-head p').textContent, pick: !!o.querySelector('.pc-pick').offsetParent,
      text: o.querySelector('.pc-table').textContent };
  });
  ok(wide.vis.join() === 'free,pro,elite,ultra' && !wide.pick, 'a computer shows every plan', wide.vis);
  ok(/Your plan/.test(wide.tags[0]) && /Start here/.test(wide.tags[1]) && wide.mine, 'the plan you are on is marked yours, never recommended to you', wide.tags);
  ok(wide.says.join('|') === 'Get Pro, $20 / month|Get Elite, $100 / month|Get Ultra, $200 / month', 'every button names its plan and price', wide.says);
  ok(/opens its page\. Nothing is charged until you confirm/.test(wide.line), 'and what pressing one does is on the screen', wide.line);
  ok(!/Context window|Full-stack builder|multi-step projects|Connect Gmail/.test(wide.text), 'and nothing is sold as paid that no plan is refused', '');
  const w16 = readFileSync('src/worker/16-site-deploys.js', 'utf8'), w32 = readFileSync('src/worker/32-teams.js', 'utf8');
  const row = await page.evaluate(() => { const at = t => [...document.querySelectorAll('.pc-table tbody tr')].find(r => r.firstChild.textContent.startsWith(t)); return ['Live apps', 'Team workspaces'].map(t => [...at(t).querySelectorAll('td')].map(d => d.textContent)); });
  const max = +(w16.match(/SITE_MAX_PER_USER\s*=\s*(\d+)/) || [])[1];
  ok(max > 0 && row[0].join() === '-,-,1,Up to ' + max && /TEAM_MIN_PLAN = 'elite'/.test(w32) && row[1].join() === '-,-,✓,✓', 'live apps and teams are what the server allows', row);
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(async () => {
    await new Promise(x => setTimeout(x, 200));
    const o = document.getElementById('ovr'), sc = o.querySelector('.pc-scroll'), sel = [...o.querySelectorAll('[data-pcpick]')];
    const vis = () => [...o.querySelectorAll('thead th[data-p]')].filter(t => t.offsetParent).map(t => t.dataset.p).join();
    const out = { first: vis(), labels: sel.map(s => s.closest('label').textContent.trim().slice(0, 11)), sideways: sc.scrollWidth - sc.clientWidth };
    const set = (i, v) => { sel[i].value = v; sel[i].dispatchEvent(new Event('change', { bubbles: true })); };
    set(1, 'ultra'); out.second = vis(); set(0, 'ultra'); out.same = [vis(), sel.map(s => s.value).join()];
    o.querySelector('[data-pcgo="ultra"]').click(); await new Promise(x => setTimeout(x, 400)); out.opened = S.tab; return out;
  });
  await page.setViewportSize({ width: 1280, height: 860 });
  ok(phone.first === 'free,pro' && phone.second === 'free,ultra' && phone.sideways <= 1, 'a phone compares two plans, nothing off the side', phone);
  ok(phone.labels[0].startsWith('First plan') && phone.labels[1].startsWith('Second plan') && phone.same[1] === 'ultra,free', 'both choices are labelled, and picking the same plan swaps them', phone);
  ok(phone.opened === 'upgrade', 'and the button opens that plan’s page', phone.opened);
}

section('A141: an answer reads at 18px and about 70 characters a line, and a size somebody chose is left alone');
{
  const r = await page.evaluate(async () => {
    const read = () => {
      const p = [...document.querySelectorAll('#cm .mr:not(.u) .mb p')].sort((a, b) => b.textContent.length - a.textContent.length)[0];
      const rg = document.createRange(); rg.selectNodeContents(p);
      return { px: parseFloat(getComputedStyle(p).fontSize), cpl: Math.round(p.textContent.length / new Set([...rg.getClientRects()].map(x => Math.round(x.top))).size) };
    };
    saveStr('amv_fs', ''); _applyFontSize(); const keep = [S.convs, S.cur];
    S.convs = [{ id: 'cr', title: 't', msgs: [{ r: 'u', c: 'Hi' }, { r: 'a', c: 'The quick brown fox jumps over the lazy dog and runs on. '.repeat(20) }] }]; S.cur = 'cr'; setTab('chat'); renderChatMsgs();
    await new Promise(x => setTimeout(x, 500)); const out = { plain: read() };
    saveStr('amv_fs', '13'); _applyFontSize(); out.small = read().px; saveStr('amv_fs', '16'); _applyFontSize(); out.large = read().px;
    saveStr('amv_fs', ''); _applyFontSize(); [S.convs, S.cur] = keep; return out;
  });
  ok(Math.abs(r.plain.px - 18.29) < 0.1 && r.plain.cpl >= 62 && r.plain.cpl <= 75, 'an account that never chose a size, new or old, reads at 18px with 62-75 characters a line (owner, Dec 23)', r);
  ok(Math.abs(r.small - 16 * 13 / 14) < 0.1 && Math.abs(r.large - 16 * 16 / 14) < 0.1, 'and Small and Large stay the sizes they were', r);
}

section('A163, A164, A175, A177: Crew opens on a short list, every card has the same line, and tasks are plainly examples');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro'); S.plan = 'pro'; setTab('crew');
    for (let i = 0; i < 100 && !(document.querySelector('#cj-grid .cj-card') && document.querySelector('#cj-cats .cj-chip')); i++) await new Promise(x => setTimeout(x, 100));
    cjCat('all');
    const cards = [...document.querySelectorAll('#cj-grid .cj-card')], more = document.querySelector('#cj-grid .cj-more');
    const lines = cards.map(c => c.querySelector('.cj-card-w').textContent.trim());
    const box = document.createElement('div'); const base = _cjList()[0];
    box.innerHTML = _cjCard({ ...base, id: 'zz1', needs: '', site: '', every: 'daily', on: true, autoId: null }); const on = box.querySelector('.cj-card-w').textContent;
    const cats = document.getElementById('cj-cats'), cs = getComputedStyle(cats);
    const out = { n: cards.length, more: more && more.textContent.trim(), lines, on, fade: /gradient/.test(cs.maskImage || cs.webkitMaskImage || ''), hidden: cats.scrollWidth > cats.clientWidth,
      arrows: [...cats.parentElement.querySelectorAll('button')].filter(b => /back|previous/i.test(b.getAttribute('aria-label') || '')).length };
    const last = cats.lastElementChild; last.focus(); await new Promise(x => setTimeout(x, 400));
    const a = last.getBoundingClientRect(), b = cats.getBoundingClientRect(); out.reach = a.left >= b.left - 1 && a.right <= b.right + 1;
    more.click(); out.after = document.querySelectorAll('#cj-grid .cj-card').length;
    setTab('tasks'); for (let i = 0; i < 80 && !document.querySelector('#vc .tk2-all, #vc .int-seemore'); i++) await new Promise(x => setTimeout(x, 100));
    const v = document.getElementById('vc'); out.tasks = { sub: /Examples to start from/.test(v.textContent), switches: v.querySelectorAll('.cw-toggle').length, schedule: /Every (day|hour|week)/.test(v.textContent), connected: /Connected/.test(v.textContent) };
    return out;
  });
  ok(r.n === 12 && r.after === 60 && r.more === 'Show more', 'twelve jobs first, then more on request, with no count of thousands', { n: r.n, after: r.after, more: r.more });
  ok(r.lines.every(l => /^[^·]+ · Every /.test(l)), 'every card says what it uses, then how often', r.lines.filter(l => !/^[^·]+ · Every /.test(l)).slice(0, 4));
  ok(/^On ?Nothing to connect · Every day.* · Next: /.test(r.on), 'and one that is on says when its next result is due', r.on);
  ok(r.hidden && r.fade && r.arrows === 0 && r.reach, 'filters that run off the side fade there, with no arrow that looks like Back, and the keyboard brings the last one into view', r);
  ok(r.tasks.sub && !r.tasks.switches && !r.tasks.schedule && !r.tasks.connected, 'Tasks says they are examples, and carries no switch, schedule or connection', r.tasks);
}

section('A169: reject does not look like edit, and a decision leaves you at the next job');
{
  const r = await page.evaluate(async () => {
    const item = (id, t) => ({ id, title: t, actionType: 'send', result: { type: 'email', to: 'sam@x.com', subject: t, body: 'Hello' } });
    store('amv_cw_approvals', [item('a1', 'One'), item('a2', 'Two'), item('a3', 'Three')]); setTab('crew');
    for (let i = 0; i < 60 && document.querySelectorAll('.apv-card').length < 3; i++) { await new Promise(x => setTimeout(x, 100)); }
    const c = document.querySelector('.apv-card[data-apv-id="a2"]'), look = q => { const s = getComputedStyle(c.querySelector(q)); return s.color + '|' + s.backgroundColor + '|' + s.borderTopColor; };
    const out = { looks: new Set([look('.apv-reject'), look('.apv-approve'), look('[data-dact="apvEdit"]')]).size };
    const at = () => { const e = document.activeElement; const k = e && e.closest('.apv-card'); return k ? k.dataset.apvId : (e && e.id) || ''; };
    c.querySelector('.apv-preview').click(); await new Promise(x => setTimeout(x, 200)); document.querySelector('.pvw-back').click(); await new Promise(x => setTimeout(x, 250)); out.back = at();
    document.querySelector('.apv-card[data-apv-id="a2"] .apv-reject').click(); await new Promise(x => setTimeout(x, 300)); out.rejected = at(); out.left = _cwApprovals().map(x => x.id).join();
    await apvReject('a3'); await new Promise(x => setTimeout(x, 300)); out.last = at();
    await apvReject('a1'); await new Promise(x => setTimeout(x, 300)); out.none = at();
    store('amv_cw_approvals', []); saveStr('amv_plan', 'free'); S.plan = 'free'; return out;
  });
  ok(r.looks === 3, 'approve, edit and reject each look like themselves', r.looks);
  ok(r.back === 'a2', 'Back from the preview returns to the same job', r.back);
  ok(r.rejected === 'a3' && r.left === 'a1,a3' && r.last === 'a1' && r.none === 'mc-cmd-input', 'after a decision the next waiting job has the keyboard, and the box when none is left', r);
}

section('A178: the same six places, by the same names, on a computer and a phone');
{
  const doors = () => page.evaluate(async () => {
    const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const out = {}, note = (k, e) => { if (shown(e) && !out[k]) out[k] = e.textContent.replace(/\s+/g, ' ').trim(); };
    const scan = () => document.querySelectorAll('#sb .snb, #bottom-nav .bn-item, #bn-build .ctxi, #nav-new, .prof-item').forEach(e => {
      const t = e.dataset.tab || e.dataset.bntab || e.dataset.ptab || (e.id === 'nav-new' ? 'chat' : '') || ({ Coding: 'script', Studio: 'studio' })[e.textContent.trim()]; if (t) note(t, e); });
    setTab('chat'); await new Promise(x => setTimeout(x, 200)); scan();
    const phone = innerWidth <= 720;
    if (phone) { document.querySelector('[data-bntab="build"]').click(); await new Promise(x => setTimeout(x, 100)); scan(); document.getElementById('bn-build')?.remove(); if (!S.sbOpen) toggleSb(); await new Promise(x => setTimeout(x, 400)); scan(); toggleSb(); }
    else { const b = document.querySelector('#sb [data-tab="build"]'); if (b.getAttribute('aria-expanded') !== 'true') b.click(); await new Promise(x => setTimeout(x, 400)); scan(); }
    document.getElementById('nav-av').click(); await new Promise(x => setTimeout(x, 200)); scan(); document.body.click();
    return out;
  });
  const wide = await doors(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const phone = await doors(); await page.setViewportSize({ width: 1280, height: 860 }); await page.waitForTimeout(300);
  const six = ['script', 'studio', 'crew', 'handoff', 'integrations'];
  ok(wide.chat && phone.chat && six.every(k => wide[k] && phone[k]), 'chat, Coding, Studio, Crew, Handoff and connections are all reachable on both', { wide, phone });
  ok(six.every(k => wide[k] === phone[k]) && !/\bdev\b/i.test(JSON.stringify([wide, phone])), 'each by one name, and never "Dev"', { wide, phone });
}

section('A180: Home goes back to the last real work, and an empty list is told apart from one still on its way');
{
  const r = await page.evaluate(async () => {
    const keep = [S.convs, S.cur, _syncWaiting], now = Date.now();
    S.convs = [{ id: 'e0', title: 'Empty one', msgs: [], created: now, updated: now }, { id: 'old', title: 'Old', msgs: [{ r: 'u', c: 'a' }], created: 1, updated: now - 9e6 },
      { id: 'new', title: 'Lisbon trip', msgs: [{ r: 'u', c: 'a' }], created: 2, updated: now - 1000 }];
    setTab('dashboard'); const go = document.querySelector('.dash-go'); const out = { go: go && go.textContent, rows: [...document.querySelectorAll('.ait .aiit')].map(e => e.textContent) };
    go && go.click(); await new Promise(x => setTimeout(x, 300)); out.opened = [S.tab, S.cur];
    S.convs = []; _syncWaiting = true; setTab('dashboard'); out.wait = [!!document.querySelector('#vc .dlg-wait'), /No conversations yet/.test(document.getElementById('vc').textContent)];
    _syncAnswered(); out.empty = [!!document.querySelector('#vc .dlg-wait'), /No conversations yet/.test(document.getElementById('vc').textContent)];
    [S.convs, S.cur, _syncWaiting] = keep; return out;
  });
  ok(r.go === 'Continue: Lisbon trip' && r.opened.join() === 'chat,new', 'Continue opens the newest chat that has something in it', r);
  ok(r.rows.join() === 'Lisbon trip,Old', 'and an empty chat is not offered as work', r.rows);
  ok(r.wait.join() === 'true,false' && r.empty.join() === 'false,true', 'waiting for the account shows waiting; only its answer says there are none', r);
}

section('A181: writing a prompt shows what using it will be like, and every prompt says whose it is');
{
  const r = await page.evaluate(async () => {
    const keep = S.prompts; S.prompts = [{ id: 'p1', title: 'Essay', cat: 'Writing', text: 'x' }, { id: 'p1766', title: 'Mine', cat: 'Writing', text: 'y', custom: true }, { id: 'pt1', title: 'Team one', cat: 'Shared', text: 'z', custom: true }, { id: 'p1766200000000', title: 'Bought', cat: 'Imported', body: 'w' }];
    setTab('prompts'); for (let i = 0; i < 60 && !document.querySelector('.pl-from'); i++) await new Promise(x => setTimeout(x, 100));
    const out = { from: [...document.querySelectorAll('.pl-from')].map(e => e.textContent) };
    document.getElementById('pl-new').click(); await new Promise(x => setTimeout(x, 200)); const live = () => document.getElementById('cp-live').textContent;
    out.start = live(); const t = document.getElementById('cp-text'); t.value = 'Plan a week in [CITY] for [NUMBER OF PEOPLE]'; t.dispatchEvent(new Event('input')); out.typed = live();
    out.labels = ['cp-title', 'cp-cat', 'cp-text'].every(id => document.querySelector('label[for="' + id + '"]')); closeOvr(); S.prompts = keep; return out;
  });
  ok(r.from.join('|') === 'From AMV|Only you|Shared by your team|From the marketplace', 'AMV’s, yours, the team’s and the marketplace’s are told apart', r.from);
  ok(/^For example.*AMV asks for: Job title, Company$/.test(r.start) && /^When you use it.*AMV asks for: City, Number of people$/.test(r.typed) && r.labels, 'the example becomes your own words as you type', r);
}

section('A173: a saved search, a draft and an application that has gone are three different things');
{
  const r = await page.evaluate(async () => {
    const was = AMVJobs.cfg(); AMVJobs.save({ ...was, applied: [], targets: { ...was.targets, roles: ['Designer'], locations: ['Lisbon'] } });
    openJobHunt(); for (let i = 0; i < 60 && !document.getElementById('jh-stand'); i++) await new Promise(x => setTimeout(x, 100));
    const rows = () => [...document.querySelectorAll('.jh-st')].map(e => e.querySelector('dt').textContent + '=' + e.querySelector('dd').firstChild.textContent.trim()), out = { a: rows() };
    document.getElementById('jh-sent-t').value = 'Designer at Acme'; document.getElementById('jh-sent-go').click(); out.b = rows(); out.list = (document.querySelector('.jh-sent') || {}).textContent || '';
    out.kept = AMVJobs.cfg().applied.map(a => a.lane + ':' + a.title); out.says = /never submits one by itself/.test(document.getElementById('jh-standing').textContent);
    AMVJobs.save(was); closeOvr(); return out;
  });
  ok(r.a.join('|') === 'Saved search=Designer · Lisbon|Drafts to review=0|Applications you sent=0' && r.says, 'each has its own line and count, and AMV claims to have sent none', r);
  ok(r.b[2] === 'Applications you sent=1' && /Designer at Acme/.test(r.list) && r.kept.join() === 'you:Designer at Acme', 'one you add is counted as sent by you, and kept', r);
}

section('A219, A221: a console figure says what it covers, and a case list says its filter, who has it, when, and whether it loaded');
{
  const r = await page.evaluate(async () => {
    const was = { user: S.user, pages: window.fetchDeadline, base: AMV_API.base }; S.user = { name: 'Owner', email: OWNER_EMAIL, ini: 'O', provider: 'email' };
    await _loadAdmin(); S.tab = 'admin'; const wait = ms => new Promise(x => setTimeout(x, ms)), at = Date.UTC(2026, 11, 21, 9, 30), out = {};
    const live = { generatedAt: at, users: { total: 9, paying: 2, byPlan: { free: 7, pro: 2 } }, revenue: { estMRR: 40, estARR: 480 }, margin: { estMonthlyCost: 5, byPlan: [], unprofitableAccounts: [], featureCost: {} }, outcomes: {}, slo: [] };
    document.getElementById('vc').innerHTML = '<div id="adm-body"></div>';
    const heads = () => [...document.querySelectorAll('#adm-body h3')].map(h => h.textContent);
    _admRenderTab('revenue', false, live); out.rev = heads().filter(h => /Recurring revenue|Where the money goes/.test(h));
    _admRenderTab('ai', false, live); out.ai = heads()[0]; _admRenderTab('overview', false, null); out.paying = [...document.querySelectorAll('.adm-kpi')].find(k => /Paying/.test(k.textContent)).textContent;
    S._admFinance = null; S._admFinanceErr = 'The transactions could not be loaded (the server answered 500).'; _admRenderTab('finance', true, null); out.fin = document.getElementById('adm-body').textContent; S._admFinanceErr = '';
    /* The accounts: a failure, then a real list. */
    let mode = 'fail'; AMV_API.base = location.origin;
    window.fetchDeadline = async (u, o) => /admin\/users/.test(u) ? (mode === 'fail' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ users: [{ email: 'a@x.com', plan: 'pro' }, { email: 'b@x.com', plan: 'free', flagged: true }, { email: 'c@x.com', plan: 'free' }], total: 3 }), { status: 200 })) : was.pages(u, o);
    _admRenderTab('users', true, null); await wait(150); out.failed = document.getElementById('adm-users').textContent; mode = 'ok';
    document.getElementById('adm-users-again').click(); await wait(200); document.querySelector('[data-uf="flagged"]').click();
    const el = document.getElementById('adm-users'), rows = () => [...el.querySelectorAll('.adm-user-main > span')].map(x => x.textContent).join();
    out.flag = [rows(), document.getElementById('adm-user-n').textContent, el.querySelector('[data-uf="flagged"]').getAttribute('aria-pressed')];
    const q = document.getElementById('adm-user-q'); q.value = 'a@'; q.dispatchEvent(new Event('input')); out.none = el.querySelector('.adm-empty').textContent; el.querySelector('.adm-empty [data-uf="all"]').click(); out.all = rows();
    window.fetchDeadline = was.pages; AMV_API.base = was.base;
    /* Fraud: open first, decided ones keep both moments. */
    const mk = (id, res) => ({ id, ts: at, risk: 'high', riskLabel: 'High', categoryLabel: 'Card testing', group: 'payments', type: 'payment', subject: id + '@x.com', confidence: .8, humanReview: true, signals: [], context: [], legitimate: ['A gift'], minEvidence: ['Receipt'], action: 'allow', actionLabel: 'Allow', linked: {}, resolution: res });
    const scan = AMVFraud.ingestScan; AMVFraud.ingestScan = () => [mk('one', null), mk('two', { action: 'allow', label: 'Allow', ts: at + 6e4 })];
    _admRenderTab('fraud', false, null); const f = document.getElementById('adm-flags'); out.open = [f.querySelectorAll('.fr-card').length, f.querySelector('.adm-cases-n').textContent, f.textContent.includes('Waiting for your decision')];
    f.querySelector('[data-admf="resolved"]').click(); out.done = [f.querySelectorAll('.fr-time li').length, /Decided by you/.test(f.textContent), /You chose: Allow/.test(f.textContent)];
    AMVFraud.ingestScan = () => []; _admRenderTab('fraud', false, null); out.empty = document.getElementById('adm-flags').textContent; AMVFraud.ingestScan = scan;
    _admRenderTab('security', false, null); out.sec = !!document.querySelector('#adm-logins [data-admf="failed"]');
    S.user = was.user; setTab('chat'); return out;
  });
  ok(r.rev.length === 2 && r.rev.every(h => /this month.*US dollars · as of 2026-12-21 09:30 UTC$/.test(h)) && /today · US dollars · this browser only/.test(r.ai), 'period, currency and the moment it is from are on the card', r);
  ok(!/^\d/.test(r.paying) && /could not be loaded \(the server answered 500\).*Try again/.test(r.fin), 'nothing is counted that was not read, and a failed statement says so', { paying: r.paying, fin: r.fin.slice(0, 200) });
  ok(/^The accounts could not be loaded\. Try again$/.test(r.failed), 'accounts that did not load are not shown as one account', r.failed);
  ok(r.flag.join('|') === 'b@x.com|1 of 3 loaded|true' && /No account like this among the 3 loaded/.test(r.none) && r.all === 'a@x.com,b@x.com,c@x.com', 'the filter in force and its count are shown, and an empty result has a way back', r);
  ok(r.open.join('|') === '1|1 of 2 flags, open|true' && r.done.join() === '2,true,true', 'a flag says who has it and when each thing happened', r);
  ok(/No fraud flags\./.test(r.empty) && r.sec, 'none at all reads differently from none like this, and sign-ins filter the same way', r.empty);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold-2') > 0) process.exitCode = 1;
done();

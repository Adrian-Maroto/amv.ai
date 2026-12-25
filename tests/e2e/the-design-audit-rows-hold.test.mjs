/* THE DESIGN AUDIT'S ROWS HOLD (Build 26 audit, worked Dec 20 onward).

   One section per audit row built in this run, each asserting what the row
   asked for as a person would meet it on the screen. docs/AUDIT-BUILD26.md
   names this suite beside each row it proves. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

section('A006: calendar links are imported from Settings, not offered as a connection');
{
  await page.evaluate(() => goSettings('privacy'));
  await page.waitForSelector('#prv-calendar', { timeout: 15000 });
  const row = await page.evaluate(() => document.getElementById('prv-calendar').closest('.prv-data-row').innerText.replace(/\s+/g, ' '));
  ok(/Import a calendar/.test(row) && /never changes it/.test(row), 'Privacy - Your data has Import a calendar, saying AMV only reads it', row);
  await page.click('#prv-calendar');
  await page.waitForTimeout(700);
  const opened = await page.evaluate(() => (document.getElementById('ovr').innerText || '').replace(/\s+/g, ' '));
  ok(/Calendars|calendar/i.test(opened), 'it opens the calendar import', opened.slice(0, 120));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const found = await page.evaluate(() => USER_SET_SECTIONS.find(p => p.id === 'privacy').find.includes('calendar'));
  ok(found === true, 'searching Settings for "calendar" finds Privacy', found);
}

section('A038: each connected account says which account it is');
{
  const html = await page.evaluate(() => {
    _connState = { state: 'ready', err: '', data: { configured: true, items: [
      { id: 'google:a', provider: 'google', name: 'Google', scopes: ['mail.read'], at: Date.now() - 86400000, account: 'alex@gmail.com' },
      { id: 'google:b', provider: 'google', name: 'Google', scopes: ['calendar.read'], at: Date.now(), account: 'alex@work.example' },
      { id: 'github:c', provider: 'github', name: 'GitHub', scopes: ['repo.read'], at: Date.now() } ] } };
    return _connBodyHTML();
  });
  const box = await page.evaluate((h) => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('.conn-row')].map(r => ({ name: r.querySelector('.conn-name').textContent, acct: (r.querySelector('.conn-acct') || {}).textContent || '' })); }, html);
  ok(box.length === 3 && box[0].acct === 'alex@gmail.com' && box[1].acct === 'alex@work.example', 'two Google connections are told apart by their address', box);
  ok(box[2].acct === '', 'a connection made before accounts were read shows no empty line', box[2]);
}

section('A034, A037: Connect waits once, named, and a failure is said in the panel');
{
  await page.evaluate(() => {
    window.__starts = 0;
    window.__realStart = AMV_API.connectStart;
    AMV_API.connectStart = async () => { window.__starts++; await new Promise(r => setTimeout(r, 400)); throw new Error('GitHub is not set up on this deployment yet.'); };
    _connState = { state: 'ready', err: '', data: { configured: true, items: [], providers: [{ id: 'github', name: 'GitHub', ready: true, scopes: ['repo.read'] }] } };
    window.__t = []; const o = window.toast; window.__ot = o; window.toast = (m) => { window.__t.push(String(m)); };
    connAdd('github');
  });
  await page.waitForSelector('#conn-go');
  await page.click('#conn-go');
  const waiting = await page.evaluate(() => ({ text: document.getElementById('conn-go').textContent, off: document.getElementById('conn-go').disabled }));
  await page.evaluate(() => document.getElementById('conn-go').click());
  ok(/Opening GitHub/.test(waiting.text) && waiting.off, 'one waiting state, naming GitHub', waiting);
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({ starts: window.__starts, err: (document.getElementById('conn-err') || {}).textContent || '', shown: !(document.getElementById('conn-err') || {}).hidden, toasts: window.__t.slice(), go: (document.getElementById('conn-go') || {}).textContent, off: (document.getElementById('conn-go') || {}).disabled }));
  ok(after.starts === 1, 'a second press started nothing', after.starts);
  ok(after.shown && /not set up/.test(after.err) && after.toasts.length === 0, 'the reason is in the panel, beside Connect, not a toast', after);
  ok(after.go === 'Connect' && after.off === false, 'and Connect can be pressed again', after);
  await page.evaluate(() => { AMV_API.connectStart = window.__realStart; window.toast = window.__ot; closeOvr(); });
}

section('A036: back from the provider, the search is as it was');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('integrations'); });
  await page.waitForSelector('#int-q', { timeout: 15000 });
  await page.fill('#int-q', 'notion');
  await page.evaluate(() => { _connSavePlace('notion'); _intQ = ''; setTab('chat'); });
  await page.waitForTimeout(300);
  await page.evaluate(() => setTab('integrations'));
  await page.waitForSelector('#int-q');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ box: document.getElementById('int-q').value, q: _intQ, left: sessionStorage.getItem('amv_conn_place') }));
  ok(r.box === 'notion' && r.q === 'notion', 'the search box and the list say notion again', r);
  ok(r.left === null, 'and it is put back once, not every visit', r.left);
  await page.evaluate(() => { sessionStorage.setItem('amv_conn_place', JSON.stringify({ at: Date.now() - 3600e3, q: 'stale' })); _intQ = ''; setTab('chat'); setTab('integrations'); });
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById('int-q').value) === '', 'a place from an hour ago is not put back', 0);
  await page.evaluate(() => intClearSearch());
}

section('A043: the country is its own choice, never the interface language');
{
  const r = await page.evaluate(async () => {
    const was = { lang: loadStr('amv_lang'), cc: loadStr('amv_cw_country') };
    _cwSetCountry('JP');
    goSettings('appearance'); await new Promise(x => setTimeout(x, 600));
    document.querySelector('#set-modal [data-lang="es"]').click(); await new Promise(x => setTimeout(x, 900));
    const chosen = _cwCountryGuess();
    _cwSetCountry('');
    const unchosen = _cwCountryGuess();
    document.querySelector('#set-modal [data-lang="en"]').click(); await new Promise(x => setTimeout(x, 600));
    const unchosenEn = _cwCountryGuess();
    saveStr('amv_cw_country', was.cc || ''); _cwSetCountry(was.cc || '');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return { chosen, unchosen, unchosenEn, lang: loadStr('amv_lang') };
  });
  ok(r.chosen === 'JP', 'Japan stays Japan when AMV is switched to Spanish', r);
  ok(r.unchosen === r.unchosenEn, 'with nothing chosen, the guess does not follow the interface language either', r);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
}

section('A044: the country list finds a country by its own name as well');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} ccPickCountry(() => {}); });
  await page.waitForSelector('#ccp-q');
  const find = async (q) => { await page.fill('#ccp-q', q); await page.waitForTimeout(150); return page.evaluate(() => [...document.querySelectorAll('#ccp-list [data-ccp]:not([hidden])')].map(b => b.dataset.ccp)); };
  const de = await find('deutschland'), jp = await find('日本'), en = await find('germany');
  ok(de.includes('DE'), 'Deutschland finds Germany', de);
  ok(jp.includes('JP'), '日本 finds Japan', jp);
  ok(en.includes('DE'), 'and the reader’s own name still does', en);
  await page.fill('#ccp-q', '');
  const row = await page.evaluate(() => document.querySelector('#ccp-list [data-ccp="DE"]').innerText.replace(/\s+/g, ' ').trim());
  ok(/Germany/.test(row) && /Deutschland/.test(row), 'Germany’s row shows both names', row);
  const us = await page.evaluate(() => document.querySelector('#ccp-list [data-ccp="US"] .ccp-own'));
  ok(us === null, 'a country whose own name is the same shows it once', us);
  await page.keyboard.press('Escape'); await page.evaluate(() => { try { closeOvr(); } catch (e) {} });
}

section('A055: Crew offers a sign-in only when this AMV offers that connection');
{
  const r = await page.evaluate(async () => {
    await _loadCrewData();
    const was = _CONN_OFFER, own = _CONN_OWN;
    _CONN_OFFER = []; _CONN_OWN = [];
    const bare = _cwConnectWays('mail.read').length; _CONN_OWN = ['mail'];
    const none = { mail: _cwConnectWays('mail.read').map(w => w[0] + ':' + w[1]), cal: _cwConnectWays('calendar.read').map(w => w[0] + ':' + w[1]) };
    _CONN_OFFER = [{ id: 'gmail', provider: 'google', grants: ['mail.read'] }];
    const gmail = { mail: _cwConnectWays('mail.read').map(w => w[0] + ':' + w[1]), cal: _cwConnectWays('calendar.read').map(w => w[0] + ':' + w[1]) };
    _CONN_OFFER = [];
    const job = (_cwJobs() || []).concat(_cwUniversalJobs() || []).find(j => (j.needs || []).includes('Calendar'));
    let sheet = '';
    if (job) { openCrewConnect(job.id, 'calendar.read'); await new Promise(x => setTimeout(x, 200)); sheet = (document.getElementById('ovr').innerText || '').replace(/\s+/g, ' '); try { closeOvr(); } catch (e) {} }
    _CONN_OFFER = was; _CONN_OWN = own;
    return { bare, none, gmail, sheet, job: job && job.id };
  });
  ok(!r.none.mail.some(w => /^oauth:/.test(w)) && r.none.mail.includes('mail:icloud'), 'no sign-in offered: no Gmail or Outlook button, mailboxes by app password stay', r.none.mail);
  ok(r.bare === 0, 'and where this AMV cannot keep a mailbox either, no way is offered that would be refused', r.bare);
  ok(r.gmail.mail.includes('oauth:google') && !r.gmail.mail.includes('oauth:microsoft'), 'Gmail offered: Gmail appears, Outlook does not', r.gmail.mail);
  ok(r.gmail.cal.length === 0, 'Gmail offered for mail does not make Google Calendar a way', r.gmail.cal);
  ok(r.job && /cannot connect a calendar yet, so this job cannot run here/.test(r.sheet) && !/Connect Google Calendar/.test(r.sheet), 'a calendar job says it cannot run here, with no button that would be refused', { job: r.job, sheet: r.sheet.slice(0, 200) });
}

section('A062: Coding has one quiet way back to the latest, and marks what is new');
{
  await page.evaluate(async () => { try { closeOvr(); } catch (e) {}
    _wsLibrary('script'); for (let i = 0; i < 80 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(r => setTimeout(r, 100));
    _DEV.log = []; for (let i = 0; i < 40; i++) { _DEV.log.push({ role: 'user', text: 'Question ' + i }); _DEV.log.push({ role: 'ai', text: 'Answer ' + i + ' '.repeat(1) + 'with a few words of reply so the turn has some height.' }); }
    renderCodeView(); await new Promise(r => setTimeout(r, 300)); });
  const st = () => page.evaluate(() => { const b = document.querySelector('#dev-shell .log-jump'), l = document.getElementById('dev-log'); return { n: document.querySelectorAll('#dev-shell .log-jump').length, on: !!(b && b.classList.contains('on')), isNew: !!(b && b.classList.contains('new')), bottom: l.scrollHeight - l.scrollTop - l.clientHeight < 4 }; });
  /* The arrow follows the scroll, and a browser tells of a scroll with its next frame - on a busy machine that is
     longer than any number written here. So each step waits for what it is about, and says what it found. */
  const at = async (want) => { let s; for (let i = 0; i < 100; i++) { s = await st(); if (Object.keys(want).every(k => s[k] === want[k])) break; await page.waitForTimeout(50); } return s; };
  let r = await at({ on: false });
  ok(r.n === 1 && !r.on, 'at the bottom: one arrow, hidden', r);
  await page.evaluate(() => { document.getElementById('dev-log').scrollTop = 0; });
  r = await at({ on: true });
  ok(r.on && !r.isNew, 'reading earlier turns: it appears', r);
  await page.evaluate(() => { _DEV.log.push({ role: 'ai', text: 'Something new arrived.' }); _devRenderLog(); });
  r = await at({ isNew: true });
  ok(r.on && r.isNew && !r.bottom, 'a new turn does not pull the reader away, and the arrow marks it', r);
  await page.click('#dev-shell .log-jump');
  r = await at({ bottom: true, on: false, isNew: false });
  ok(r.bottom && !r.on && !r.isNew, 'pressed: at the latest, and the arrow goes', r);
  await page.evaluate(() => { _devRenderLog(); });
  ok((await st()).n === 1, 'a redraw does not add a second arrow', 1);
  await page.evaluate(() => setTab('chat'));
}

section('A062: Studio has the same arrow');
{
  await page.evaluate(() => { const now = Date.now();
    const hist = []; for (let i = 0; i < 30; i++) hist.push({ brief: 'Change ' + i + ': make the heading larger and the colours warmer', html: '<h1>P' + i + '</h1>', ts: now - (30 - i) * 1000, said: 'Made the heading larger and the colours warmer, step ' + i + '.' });
    _SESSIONS = [{ id: 'sess_j', kind: 'studio', title: 'A poster', updated: now, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'A poster', html: '<h1>P</h1>', history: hist }], activeId: 'a1' } }];
    _persistSessions(); _sessResume('sess_j'); });
  await page.waitForSelector('#st-log', { timeout: 20000 });
  await page.waitForTimeout(500);
  const r = await page.evaluate(async () => { const l = document.getElementById('st-log'); l.scrollTop = 0;
    const b = document.querySelector('.log-jump-w .log-jump'); for (let i = 0; i < 100 && !(b && b.classList.contains('on')); i++) await new Promise(x => setTimeout(x, 50)); return { n: document.querySelectorAll('#st-log ~ .log-jump-w').length, scrolls: l.scrollHeight > l.clientHeight, on: !!(b && b.classList.contains('on')) }; });
  ok(r.n === 1, 'Studio’s transcript has one arrow beside it', r);
  ok(r.scrolls && r.on, 'and it appears once the reader scrolls up', r);
  await page.evaluate(() => setTab('chat'));
}

section('A063: what you send appears once, at once, and stays one message');
{
  const r = await page.evaluate(async () => {
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    _DEV.log = []; renderCodeView();
    const realReady = window._agentReady, realAgent = window._devSendAgent;
    let release; const gate = new Promise(x => release = x);
    window._agentReady = () => true;
    window._devSendAgent = async () => { await gate; _DEV.log.push({ role: 'ai', text: 'Done - the page has a menu now.' }); _devRenderLog(); };
    const count = () => [...document.querySelectorAll('#dev-log .dev-msg-u')].filter(e => e.textContent === 'Add a menu page').length;
    const p = _devSend('Add a menu page');
    await new Promise(x => setTimeout(x, 50));
    const during = count();
    release(); await p; await new Promise(x => setTimeout(x, 100));
    const after = count(), reply = /menu now/.test(document.getElementById('dev-log').textContent);
    window._agentReady = realReady; window._devSendAgent = realAgent;
    return { during, after, reply };
  });
  ok(r.during === 1, 'on screen before any answer arrives', r);
  ok(r.after === 1 && r.reply, 'and still one message once the answer is in', r);
  await page.evaluate(() => setTab('chat'));
}

section('A064: nothing jumps while a Coding answer arrives (measured, not looked at)');
{
  const r = await page.evaluate(async () => {
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    _DEV.log = [{ role: 'user', text: 'Make a site' }, { role: 'ai', text: 'Done.' }]; renderCodeView(); await new Promise(x => setTimeout(x, 400));
    const shifts = []; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) shifts.push(e.value); }); po.observe({ type: 'layout-shift' });
    const realReady = window._agentReady, realAgent = window._devSendAgent;
    let release; const gate = new Promise(x => release = x);
    window._agentReady = () => true;
    window._devSendAgent = async () => { const e = { role: 'ai', text: '' }; _DEV.log.push(e); _devRenderLog(); await gate;
      for (const w of 'Adding a menu page with the dishes and prices now.'.split(' ')) { e.text += (e.text ? ' ' : '') + w; _devRenderLog(); await new Promise(x => setTimeout(x, 30)); } };
    const p = _devSend('Add a menu page'); await new Promise(x => setTimeout(x, 300));
    const at = () => [...document.querySelectorAll('#dev-log .dev-msg-u')].pop().getBoundingClientRect().top;
    const u = at(); release(); await p; await new Promise(x => setTimeout(x, 300));
    const u2 = at(); po.disconnect();
    window._agentReady = realReady; window._devSendAgent = realAgent;
    return { cls: shifts.reduce((a, b) => a + b, 0), moved: Math.abs(u2 - u) };
  });
  ok(r.cls < 0.01, 'layout shift while the answer streams in stays near zero', r);
  ok(r.moved < 1, 'the message you sent does not move when the answer starts', r);
  await page.evaluate(() => setTab('chat'));
}

section('A065: steps that land together are drawn once');
{
  const r = await page.evaluate(async () => {
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    const real = window._devRenderLog; let n = 0;
    window._devRenderLog = function () { n++; return real.apply(this, arguments); };
    for (let i = 0; i < 20; i++) _devRenderLogSoon();
    const sync = n;
    await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
    window._devRenderLog = real;
    return { sync, frames: n };
  });
  ok(r.sync === 0 && r.frames === 1, 'twenty redraw requests in one moment: one redraw, on the next frame', r);
  await page.evaluate(() => setTab('chat'));
}

section('A067: one conversation style in chat, Coding and Studio');
{
  const st = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e);
    return { font: c.fontFamily.split(',')[0].replace(/"/g, ''), size: c.fontSize, lh: c.lineHeight, pad: c.padding, rad: c.borderRadius, bg: c.backgroundColor }; }, sel);
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('chat'); setMsgs([{ r: 'u', c: 'Make a site for my bakery' }, { r: 'a', c: 'Here is a plan.' }]); renderChatMsgs(); });
  await page.waitForTimeout(300);
  const chat = await st('#cm .mb.u');
  await page.evaluate(async () => { _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    _DEV.log = [{ role: 'user', text: 'Make a site for my bakery' }, { role: 'ai', text: 'Here is a plan.' }]; renderCodeView(); });
  await page.waitForTimeout(400);
  const cu = await st('#dev-log .dev-msg-u'), ca = await st('#dev-log .dev-ai-txt p');
  await page.evaluate(() => { const now = Date.now(); _SESSIONS = [{ id: 'sess_s', kind: 'studio', title: 'A poster', updated: now, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'Make a site for my bakery', html: '<h1>P</h1>', history: [{ brief: 'Make a site for my bakery', html: '<h1>P</h1>', ts: now, said: 'Here is a plan.' }] }], activeId: 'a1' } }]; _persistSessions(); _sessResume('sess_s'); });
  await page.waitForSelector('#st-log .st-u'); await page.waitForTimeout(300);
  const su = await st('#st-log .st-u'), sa = await st('#st-log .st-said');
  ok(cu.pad === chat.pad && su.pad === chat.pad && cu.rad === chat.rad && su.rad === chat.rad && cu.bg === chat.bg && su.bg === chat.bg, 'your message is chat’s bubble in Coding and Studio: padding, corners, colour', { chat, cu, su });
  ok(ca.font === 'Inter' && sa.font === 'Inter' && ca.size === sa.size && ca.lh === sa.lh, 'AMV’s reply is set the same in Coding and Studio', { ca, sa });
  await page.evaluate(() => setTab('chat'));
}

section('A068: only a new row fades in, briefly, and not with reduced motion');
{
  const r = await page.evaluate(async () => {
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    _DEV.log = [{ role: 'user', text: 'One' }, { role: 'ai', text: 'Two' }]; renderCodeView(); await new Promise(x => setTimeout(x, 300));
    const opened = document.querySelectorAll('#dev-log .row-in').length;
    const e = { role: 'ai', text: 'Three' }; _DEV.log.push(e); _devRenderLog();
    const last = document.getElementById('dev-log').lastElementChild;
    const added = last.classList.contains('row-in'), anim = getComputedStyle(last).animationName, dur = getComputedStyle(last).animationDuration;
    e.text = 'Three, and more'; _devRenderLog();
    const redrawn = document.getElementById('dev-log').lastElementChild.classList.contains('row-in');
    document.documentElement.classList.add('reduce-motion');
    _DEV.log.push({ role: 'ai', text: 'Four' }); _devRenderLog();
    const calm = getComputedStyle(document.getElementById('dev-log').lastElementChild).animationName;
    document.documentElement.classList.remove('reduce-motion');
    return { opened, added, anim, dur, redrawn, calm };
  });
  ok(r.opened === 0, 'opening a project does not fade in its whole history', r);
  ok(r.added && r.anim === 'row-in' && parseFloat(r.dur) <= 0.2, 'a new turn fades in, in under a fifth of a second', r);
  ok(!r.redrawn, 'the same turn redrawn as it grows does not fade again', r);
  ok(r.calm === 'none', 'with reduced motion, nothing fades', r);
  await page.evaluate(() => setTab('chat'));
}

section('A069: an unfinished turn keeps its work, says why, and offers to keep going');
{
  const r = await page.evaluate(async () => {
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    _DEV.log = [{ role: 'user', text: 'Add a menu page' }, { role: 'ai', text: 'Added the page; the prices were next.', why: 'stopped', steps: [{ name: 'write_file', input: { path: 'menu.html' }, ok: true }] }];
    renderCodeView(); await new Promise(x => setTimeout(x, 300));
    const line = (document.querySelector('#dev-log .dev-unfin') || {}).textContent || '';
    const kept = /Added the page/.test(document.getElementById('dev-log').textContent);
    let sent = ''; const real = window._devSend; window._devSend = (t) => { sent = t; };
    document.querySelector('#dev-log [data-dev-more]').click();
    window._devSend = real;
    _DEV.log.push({ role: 'user', text: 'Something else' }); _devRenderLog();
    const older = !!document.querySelector('#dev-log [data-dev-more]');
    _DEV.log = [{ role: 'user', text: 'x' }, { role: 'ai', text: 'Done.', why: 'done' }]; _devRenderLog();
    const finished = document.querySelectorAll('#dev-log .dev-unfin').length;
    return { line, kept, sent, older, finished };
  });
  ok(r.kept && /You stopped this before it finished/.test(r.line), 'the work so far stays, with why it stopped', r);
  ok(/Keep going with the rest/.test(r.sent), 'Keep going asks for the rest', r.sent);
  ok(!r.older, 'only the latest turn offers it', r);
  ok(r.finished === 0, 'a finished turn says nothing of the kind', r);
  await page.evaluate(() => setTab('chat'));
}

section('A070: the conversation redrawing never rebuilds the preview');
{
  const r = await page.evaluate(async () => {
    const now = Date.now();
    _SESSIONS = [{ id: 'sess_p', kind: 'studio', title: 'A poster', updated: now, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'A poster', html: '<h1>Poster</h1>', history: [{ brief: 'A poster', html: '<h1>Poster</h1>', ts: now, said: 'Made it.' }] }], activeId: 'a1' } }];
    _persistSessions(); _sessResume('sess_p');
    for (let i = 0; i < 60 && !document.querySelector('#vc iframe'); i++) await new Promise(x => setTimeout(x, 100));
    const f0 = document.querySelector('#vc iframe'), s0 = f0 && (f0.srcdoc || f0.src);
    let changed = 0; const mo = new MutationObserver(ms => { changed += ms.length; });
    if (f0) mo.observe(f0, { attributes: true, attributeFilter: ['srcdoc', 'src'] });
    const a = _studioActive(); const log = document.getElementById('st-log');
    let drawn = 0;
    for (let i = 0; i < 20; i++) { a.history[a.history.length - 1].said = 'Made it' + '.'.repeat(i + 1); window._stRedrawLog(); if (document.getElementById('st-log').textContent.includes('Made it' + '.'.repeat(i + 1))) drawn++; await new Promise(x => setTimeout(x, 15)); }
    await new Promise(x => setTimeout(x, 300)); mo.disconnect();
    const f1 = document.querySelector('#vc iframe');
    return { had: !!f0, same: f0 === f1, changed, drawn, kept: f1 && (f1.srcdoc || f1.src) === s0 };
  });
  ok(r.drawn === 20, 'the transcript really redrew twenty times', r);
  ok(r.had && r.same && r.changed === 0 && r.kept, 'Studio: the design’s frame is the same element, never reloaded, while the transcript changes', r);
  await page.evaluate(() => setTab('chat'));
}

section('A073: an empty library is one thing to do');
{
  const look = () => page.evaluate(() => { const v = (e) => !!(e && e.offsetParent);
    return { news: [...document.querySelectorAll('#vc button')].filter(b => v(b) && /New design/.test(b.textContent)).length,
             search: v(document.getElementById('ws-q')), sort: v(document.querySelector('#vc .ws-lib-bar')) }; });
  await page.evaluate(async () => { const keep = _SESSIONS; window.__keep = keep; _SESSIONS = []; _persistSessions(); _wsLibrary('studio'); await new Promise(x => setTimeout(x, 800)); });
  const empty = await look();
  await page.evaluate(async () => { const now = Date.now(); _SESSIONS = [{ id: 'sess_l', kind: 'studio', title: 'A poster', updated: now, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'A poster', html: '<h1>P</h1>', history: [] }], activeId: 'a1' } }]; _persistSessions(); _wsLibrary('studio'); await new Promise(x => setTimeout(x, 800)); });
  const one = await look();
  ok(empty.news === 1 && !empty.search && !empty.sort, 'nothing made yet: one New design, and no search, filters or sort over nothing', empty);
  ok(one.news === 1 && one.search && one.sort, 'with a design, the tools are there, with one New design', one);
  await page.evaluate(() => setTab('chat'));
}

section('A080: a project comes back as it was being looked at');
{
  const r = await page.evaluate(async () => {
    const now = Date.now(), log = []; for (let i = 0; i < 30; i++) { log.push({ role: 'user', text: 'Ask ' + i }); log.push({ role: 'ai', text: 'Answer ' + i + ' with enough words to give the turn some height on the screen.' }); }
    _SESSIONS = [{ id: 'sess_a', kind: 'dev', title: 'Bakery', updated: now, state: { log, project: { 'index.html': { content: '<h1>Bakery</h1>' }, 'menu.html': { content: '<h1>Menu</h1>' } }, activePath: 'menu.html' } },
                 { id: 'sess_b', kind: 'dev', title: 'Gym', updated: now - 1, state: { log: log.slice(), project: { 'index.html': { content: '<h1>Gym</h1>' } }, activePath: 'index.html' } }];
    _persistSessions(); _sessResume('sess_a');
    for (let i = 0; i < 80 && !document.getElementById('dev-log'); i++) await new Promise(x => setTimeout(x, 100));
    await new Promise(x => setTimeout(x, 400));
    const lg = document.getElementById('dev-log'); lg.scrollTop = 200; lg.dispatchEvent(new Event('scroll')); await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
    _splitApply('dev-shell', 40); document.getElementById('dev-split').dispatchEvent(new Event('pointerup'));
    _sessFlush('dev');
    _sessResume('sess_b'); await new Promise(x => setTimeout(x, 600));
    /* Somewhere else in the other project, so nothing but A's own memory can
       put A back at 200. */
    const lb = document.getElementById('dev-log'); lb.scrollTop = 520; lb.dispatchEvent(new Event('scroll', { bubbles: true })); await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
    _sessFlush('dev');
    const bSplit = getComputedStyle(document.getElementById('dev-shell')).getPropertyValue('--dev-split').trim();
    _sessResume('sess_a'); await new Promise(x => setTimeout(x, 800));
    const lg2 = document.getElementById('dev-log');
    return { y: lg2.scrollTop, split: getComputedStyle(document.getElementById('dev-shell')).getPropertyValue('--dev-split').trim(), file: _DEV.activePath, bSplit, saved: (_SESSIONS.find(x => x.id === 'sess_a').state.view || {}) };
  });
  ok(Math.abs(r.y - 200) < 4, 'back at the same place in the conversation', r);
  ok(r.split === '40%' && r.file === 'menu.html', 'with its own split and the file that was open', r);
  ok(r.saved.y === 200 && r.saved.split === 40, 'kept with the project, not with the device', r.saved);
  await page.evaluate(() => setTab('chat'));
}

section('A083: a project saved before its earlier messages were kept says how many are missing');
{
  /* What is kept, and showing it, is in a-long-project-keeps-its-first-turns. */
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise(x => setTimeout(x, ms));
    const now = Date.now(), log = []; for (let i = 0; i < 30; i++) { log.push({ role: 'user', text: 'Ask ' + i }); log.push({ role: 'ai', text: 'Answer ' + i }); }
    _SESSIONS = [{ id: 'sess_c', kind: 'dev', title: 'Long one', updated: now, state: { log: log.slice(-40), cut: 20, project: { 'index.html': { content: '<h1>x</h1>' } }, activePath: 'index.html' } }];
    const open = async (id) => { _sessResume(id); for (let i = 0; i < 80 && (_DEV.opening || !window._devNotes || !document.getElementById('dev-log')); i++) await wait(50); await wait(200); };
    const said = () => { const b = document.getElementById('dev-cut'); return b ? { text: b.textContent, button: !!b.querySelector('button'), above: b.nextElementSibling === document.getElementById('dev-log') } : null; };
    _persistSessions(); await open('sess_c'); const first = said();
    _DEV.log.push({ role: 'user', text: 'one more' }); _DEV.log.push({ role: 'ai', text: 'ok' }); _sessFlush('dev'); await wait(400); _sessFlush('dev');
    const st = _SESSIONS.find(x => x.id === 'sess_c').state, then = { log: st.log.length, cut: st.cut };
    await open('sess_c'); const two = said(); document.querySelector('#dev-cut button').click(); await wait(300); const after = said(), n = _DEV.log.length;
    _SESSIONS = [{ id: 'sess_d', kind: 'dev', title: 'Short', updated: now, state: { log: log.slice(0, 4), project: { 'a.html': { content: 'x' } }, activePath: 'a.html' } }]; _persistSessions(); await open('sess_d');
    return { first, then, two, after, n, short: !!document.getElementById('dev-cut') };
  });
  ok(r.first && /^20 earlier messages of this project are not kept on this device\.$/.test(r.first.text) && r.first.above && !r.first.button, 'the conversation says so, above it', r.first);
  ok(r.then.log === 40 && r.then.cut === 22, 'the count adds up as the project goes on', r.then);
  ok(r.two.button && r.n === 42 && /^20 earlier/.test(r.after.text) && !r.after.button, 'what is let go from now on is kept, and the twenty that are gone are still said', r);
  ok(!r.short, 'a project that lost nothing says nothing', r.short);
  await page.evaluate(() => setTab('chat'));
}

section('A084: Coding says when it last saved, and offers a way out when it cannot');
{
  const r = await page.evaluate(async () => {
    const now = Date.now();
    _SESSIONS = [{ id: 'sess_s', kind: 'dev', title: 'Bakery', updated: now, state: { log: [{ role: 'user', text: 'x' }], project: { 'index.html': { content: '<h1>x</h1>' } }, activePath: 'index.html' } }];
    _persistSessions(); _sessResume('sess_s'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100));
    await new Promise(x => setTimeout(x, 400));
    _devSetFile('index.html', '<h1>Bakery</h1>'); _sessFlush('dev'); await new Promise(x => setTimeout(x, 100));
    const ok1 = (document.getElementById('dev-saved') || {}).textContent || '';
    const real = Storage.prototype.setItem; const t0 = window.toast; window.toast = () => {};
    Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; e.code = 22; throw e; };
    _devSetFile('index.html', '<h1>Bakery 2</h1>'); _sessFlush('dev'); await new Promise(x => setTimeout(x, 100));
    Storage.prototype.setItem = real; window.toast = t0;
    const bad = document.getElementById('dev-saved'); const badText = bad.textContent;
    let downloaded = 0; const rd = window._devDownloadProject; window._devDownloadProject = () => { downloaded++; };
    bad.querySelector('button').click(); window._devDownloadProject = rd;
    _sessFlush('dev'); await new Promise(x => setTimeout(x, 100));
    const back = document.getElementById('dev-saved').textContent;
    return { ok1, badText, downloaded, back };
  });
  ok(/Saved just now/.test(r.ok1), 'a save that worked says so', r.ok1);
  ok(/Not saved on this device - its storage is full/.test(r.badText) && r.downloaded === 1, 'a save that failed says so, and Download it keeps the work', r);
  ok(/Saved just now/.test(r.back), 'and once a save works again, it says that', r.back);
  await page.evaluate(() => setTab('chat'));
}

section('A074: Preview, Code and the actions sit in the same places in Coding and Studio');
{
  const place = () => page.evaluate(() => { const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width)]; };
    const btn = (t) => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === t);
    return { prev: r(btn('Preview')), code: r(btn('Code')), dl: r([...document.querySelectorAll('button')].find(b => b.offsetParent && /Download/i.test(b.getAttribute('aria-label') || b.title || ''))), box: r(document.querySelector('#dev-msg, #studio-refine')) }; });
  await page.evaluate(async () => { const now = Date.now(); _SESSIONS = [{ id: 'p1', kind: 'dev', title: 'Bakery', updated: now, state: { log: [{ role: 'user', text: 'x' }, { role: 'ai', text: 'Done.' }], project: { 'index.html': { content: '<h1>B</h1>' } }, activePath: 'index.html', view: { panel: 'preview' } } },
    { id: 'p2', kind: 'studio', title: 'Poster', updated: now - 1, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'A poster', html: '<h1>P</h1>', history: [{ brief: 'A poster', html: '<h1>P</h1>', ts: now, said: 'Made it.' }] }], activeId: 'a1' } }];
    _persistSessions(); _sessResume('p1'); await new Promise(x => setTimeout(x, 1200)); });
  const c = await place();
  await page.evaluate(async () => { _sessResume('p2'); await new Promise(x => setTimeout(x, 1500)); });
  const st = await place();
  const near = (a, b) => a && b && Math.abs(a[1] - b[1]) <= 2 && Math.abs((a[0] + a[2]) - (b[0] + b[2])) <= 40;
  ok(near(c.prev, st.prev) && near(c.code, st.code), 'Preview and Code: same row, same place at the right', { c, st });
  ok(near(c.dl, st.dl), 'download: the same place in both', { c: c.dl, st: st.dl });
  ok(c.box && st.box && Math.abs(c.box[0] - st.box[0]) <= 24, 'and the box you type in starts in the same column', { c: c.box, st: st.box });
  await page.evaluate(() => setTab('chat'));
}

section('A097: before Send, the form says who gets what');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} S._hoPulled = null; setTab('handoff'); });
  await page.waitForSelector('#ho-title', { timeout: 15000 });
  const sum = () => page.evaluate(() => { const e = document.getElementById('ho-sum'); return e && !e.hidden ? e.textContent : ''; });
  await page.fill('#ho-title', 'Q3 intro deck'); await page.fill('#ho-to', 'dana@exam');
  const partial = await sum();
  await page.fill('#ho-to', 'dana@example.com');
  const plain = await sum();
  await page.evaluate(() => { S._hoPulled = { kind: 'studio', ref: 'x', title: 'Jazz poster' }; _hoShowPulled(); });
  const withWork = await sum();
  await page.fill('#ho-to', 'crew');
  const crew = await sum();
  ok(partial === '', 'nothing is said while the address is not one', partial);
  ok(plain === 'dana@example.com will get: Q3 intro deck', 'the recipient and the title', plain);
  ok(withWork === 'dana@example.com will get: Q3 intro deck · Design: Jazz poster', 'and the piece of work that goes with it', withWork);
  ok(/^Your Crew agent will get:/.test(crew), 'crew is named as your Crew agent', crew);
  await page.evaluate(() => { S._hoPulled = null; document.getElementById('ho-title').value = ''; document.getElementById('ho-to').value = ''; setTab('chat'); });
}

section('A099: handed-over work opens on a device that never had it, as itself');
{
  const r = await page.evaluate(async () => {
    const was = { base: AMV_API.base, item: AMV_API.handoffItem, tok: AMV_API.token };
    AMV_API.base = 'https://stub.amv.test'; AMV_API.token = AMV_API.token || 't';
    const items = {
      hd1: { id: 'hd1', kind: 'studio', title: 'Jazz poster', v: 3, from: 'dana@example.com', to: 'sam@example.com', data: { state: { artifacts: [{ id: 'a9', type: 'graphic', brief: 'Jazz poster', html: '<h1>Jazz</h1>', history: [{ brief: 'Jazz poster', html: '<h1>Jazz</h1>', ts: 1 }] }], activeId: 'a9' } } },
      hd2: { id: 'hd2', kind: 'dev', title: 'Gym site', v: 2, from: 'dana@example.com', to: 'sam@example.com', data: { state: { log: [{ role: 'user', text: 'Make a gym site' }], project: { 'index.html': { content: '<h1>Gym</h1>' } }, activePath: 'index.html' } } },
    };
    AMV_API.handoffItem = async (id) => items[id];
    _SESSIONS = []; _persistSessions();
    await _hoOpenItem('hd1'); await new Promise(x => setTimeout(x, 1200));
    const studio = { tab: S.tab, design: (_studioActive() || {}).brief, ho: (_SESSIONS.find(x => x.ho && x.ho.id === 'hd1') || {}).ho };
    await _hoOpenItem('hd2'); await new Promise(x => setTimeout(x, 1200));
    const code = { tab: S.tab, file: (_DEV.project['index.html'] || {}).content, ho: (_SESSIONS.find(x => x.ho && x.ho.id === 'hd2') || {}).ho };
    const before = _SESSIONS.length; await _hoOpenItem('hd1'); await new Promise(x => setTimeout(x, 600));
    const again = _SESSIONS.length;
    AMV_API.base = was.base; AMV_API.handoffItem = was.item; AMV_API.token = was.tok;
    return { studio, code, before, again };
  });
  ok(r.studio.tab === 'studio' && r.studio.design === 'Jazz poster' && r.studio.ho.role === 'to' && r.studio.ho.v === 3, 'a design opens in Studio, as the version it is, marked as received', r.studio);
  ok(r.code.tab === 'script' && r.code.file === '<h1>Gym</h1>' && r.code.ho.v === 2, 'a project opens in Coding with its files', r.code);
  ok(r.again === r.before, 'opening it again opens the same copy, not a second one', r);
  await page.evaluate(() => setTab('chat'));
}

section('A106: work that cannot be opened says so on its card, with a way on');
{
  await page.evaluate(() => { store('amv_handoffs_in', [{ id: 'hgone', from: 'dana@example.com', to: 'sam@example.com', title: 'Q3 deck', status: 'open', at: Date.now(), item: { kind: 'studio', title: 'Jazz poster' } }]);
    window.__was = { base: AMV_API.base, item: AMV_API.handoffItem, tok: AMV_API.token }; AMV_API.base = 'https://stub.amv.test'; AMV_API.token = AMV_API.token || 't';
    AMV_API.handoffItem = async () => { throw new Error('That work could not be opened.'); };
    S._hoInbox = 'received'; S._hoNoSync = true; setTab('handoffs'); });
  await page.waitForSelector('.ho-card[data-ho-id="hgone"]', { timeout: 15000 });
  await page.click('.ho-card[data-ho-id="hgone"]'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const g = document.querySelector('.ho-card[data-ho-id="hgone"] .ho-gone'); return { text: g ? g.textContent : '', retry: !!(g && g.querySelector('button')) }; });
  ok(/may have been removed or no longer be shared with you/.test(r.text) && /ask dana@example.com to hand it over again/.test(r.text), 'the card says why it may be, and who to ask', r.text);
  let opened = await page.evaluate(async () => { let n = 0; AMV_API.handoffItem = async () => { n++; return { id: 'hgone', kind: 'studio', title: 'Jazz poster', v: 1, from: 'dana@example.com', to: 'sam@example.com', data: { state: { artifacts: [{ id: 'z', type: 'graphic', brief: 'Jazz poster', html: '<h1>J</h1>', history: [] }], activeId: 'z' } } }; };
    document.querySelector('.ho-card[data-ho-id="hgone"] .ho-gone button').click(); await new Promise(x => setTimeout(x, 1200)); return { n, tab: S.tab }; });
  ok(r.retry && opened.n >= 1 && opened.tab === 'studio', 'Try again tries again, and opens it when it can', opened);
  await page.evaluate(() => { AMV_API.base = window.__was.base; AMV_API.handoffItem = window.__was.item; AMV_API.token = window.__was.tok; store('amv_handoffs_in', []); setTab('chat'); });
}

/* One row with Back and the title, under the app's bar, until Dec 22: the owner asked for
   a page with nothing of the app around it. The row that stays is Back and whose page it
   is, and the title starts right under it (the-plan-page-is-a-page-of-its-own). */
section('A107, A112, A121: Plans starts near the top, under a row that stays, and marks the plan you are on');
{
  const r = await page.evaluate(async () => { const was = loadStr('amv_plan'); saveStr('amv_plan', 'pro'); S.plan = 'pro'; setTab('plans'); await new Promise(x => setTimeout(x, 700));
    const at = () => document.getElementById('pl2-back').getBoundingClientRect().top, was0 = at(), t = document.querySelector('.pl2-t').getBoundingClientRect().top;
    document.querySelector('#vc > .sv').scrollTop = 400; const stays = at() === was0; document.querySelector('#vc > .sv').scrollTop = 0;
    const cur = document.querySelector('.pl2-card.cur'), free = document.querySelector('.pl2-card[data-plan="free"] .pl2-cta');
    const manage = document.querySelector('.pl2-manage');
    const out = { title: Math.round(t), stays,
      cur: cur && cur.dataset.plan, curTag: cur && (cur.querySelector('.pl2-tag-cur') || {}).textContent, free: free && free.textContent, manage: manage && manage.getAttribute('data-gs') };
    saveStr('amv_plan', was || 'free'); S.plan = was || 'free'; return out; });
  ok(r.title >= 60 && r.title <= 100, 'the title starts right under the row, not a hundred pixels down', r.title);
  ok(r.stays, 'Back does not scroll away', r);
  ok(r.cur === 'pro' && r.curTag === 'Your plan', 'the plan you are on is marked as yours', r);
  ok(r.free === 'Switch to Free' && r.manage === 'billing', 'managing the subscription is its own link, not a plan card’s button', r);
  await page.evaluate(() => setTab('chat'));
}

section('A120, A121, A123: Configure has no sticky panel, the same row on top, and on a phone the order you decide in');
{
  const desk = await page.evaluate(async () => { const was = loadStr('amv_plan'); saveStr('amv_plan', 'free'); openUpgrade('pro'); await new Promise(x => setTimeout(x, 900));
    const side = document.querySelector('.upg2-side'), back = document.querySelector('#vc > .pay-top #upg-back').getBoundingClientRect(), t = document.querySelector('.upg2-title').getBoundingClientRect();
    const out = { sticky: getComputedStyle(side).position, row: t.top - back.bottom };
    saveStr('amv_plan', was || 'free'); setTab('chat'); return out; });
  ok(desk.sticky !== 'sticky' && desk.row >= 0 && desk.row <= 40, 'the summary does not stick, and the title is right under the way back', desk);
  const ph = await bootApp({ viewport: { width: 390, height: 844 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  await ph.page.route(/amv\.homes/, r => r.abort());
  const r = await ph.page.evaluate(async () => { saveStr('amv_plan', 'free'); openUpgrade('pro'); await new Promise(x => setTimeout(x, 1200));
    const top = (e) => e ? e.getBoundingClientRect().top : NaN;
    const by = (re) => [...document.querySelectorAll('#vc h2,#vc h3,#vc div,#vc p')].find(e => e.children.length < 3 && re.test(e.textContent.trim()));
    return { billing: top(by(/^Billing$/)), summary: top(document.querySelector('.upg2-side')), consent: top(document.querySelector('#vc input[type=checkbox]')), pay: top([...document.querySelectorAll('#vc button')].find(b => /Continue to payment/.test(b.textContent))), feats: top(by(/^What you get$/)) }; });
  ok(r.billing < r.summary && r.summary < r.consent && r.consent < r.pay && r.pay < r.feats, 'plan, billing, the summary, the agreement, then pay - and what you get after', r);
  await ph.close();
}

section('A134: cancelling is a real target, and says the day it would end');
{
  const r = await page.evaluate(async () => { const was = loadStr('amv_plan'); saveStr('amv_plan', 'pro'); S.plan = 'pro';
    const d = new Date(2027, 0, 20, 12); S.renewal = { renewsAt: d.getTime(), autoRenew: true };
    goSettings('billing'); await new Promise(x => setTimeout(x, 900));
    const b = document.getElementById('bill-cancel').getBoundingClientRect();
    const line = document.querySelector('.bill-leave-s').textContent;
    S.renewal = null; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    saveStr('amv_plan', was || 'free'); S.plan = was || 'free'; return { h: Math.round(b.height), line, want: d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }; });
  ok(r.h >= 44, 'Cancel subscription is at least 44px tall', r.h);
  ok(r.line.includes('If you cancel, you keep Pro until ' + r.want), 'and says the day the plan would end', r);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
}

section('A137: the activity bars have their numbers behind them');
{
  const r = await page.evaluate(async () => { const real = AMVValue.daily; const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); days.push({ day: d.toISOString().slice(0, 10), count: i === 0 ? 7 : (i % 3) }); }
    AMVValue.daily = () => days; goSettings('usage'); await new Promise(x => setTimeout(x, 900));
    const m = document.getElementById('set-modal'); const chart = m.querySelector('.trend-chart'); const tbl = m.querySelector('.trend-tbl table');
    const rows = tbl ? [...tbl.querySelectorAll('tbody tr')].map(r => r.querySelector('td').textContent) : [];
    AMVValue.daily = real; return { label: chart && chart.getAttribute('aria-label'), role: chart && chart.getAttribute('role'), rows, total: days.reduce((a, d) => a + d.count, 0) }; });
  ok(r.role === 'img' && r.label.includes(String(r.total) + ' in all'), 'the chart says what it shows, with the total', r.label);
  ok(r.rows.length === 14 && r.rows[13] === '7', 'and a table gives each of the fourteen days its number', r.rows);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
}

section('A162: Crew’s box, its running summary and its jobs share the same edges');
{
  const r = await page.evaluate(async () => { const was = loadStr('amv_plan'); saveStr('amv_plan', 'pro'); S.plan = 'pro'; setTab('crew'); await new Promise(x => setTimeout(x, 2000));
    const framed = (el) => { while (el && el !== document.body && getComputedStyle(el).borderTopWidth === '0px') el = el.parentElement; return el; };
    const e = (el) => { el = framed(el); if (!el || el === document.body) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; };
    const box = e(document.querySelector('#vc textarea, #vc input[type=text]'));
    const run = e(document.querySelector('#crew-now .crw-box'));
    const jobs = e(document.querySelector('#vc input[type=search], #vc [placeholder="Search jobs"]'));
    saveStr('amv_plan', was || 'free'); S.plan = was || 'free'; setTab('chat'); return { box, run, jobs }; });
  const same = (a, b) => a && b && Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2;
  ok(same(r.run, r.jobs), 'the running summary and the job search line up, edge to edge', r);
  ok(r.box && r.box[0] >= r.run[0] - 2 && r.box[1] <= r.run[1] + 2, 'inside the same column as the box', r);
}

section('A192, A196: sign-in’s small links are real targets; Show keeps its state and your place');
{
  const ph = await bootApp({ viewport: { width: 390, height: 844 }, user: null });
  await ph.page.route(/amv\.homes/, r => r.abort());
  await ph.page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); openAuth('login'); }); await ph.page.waitForTimeout(600);
  const alt = await ph.page.$('#ovr :text("Use a password instead")'); if (alt && await alt.isVisible()) { await alt.click(); await ph.page.waitForTimeout(300); }
  const small = await ph.page.evaluate(() => [...document.querySelectorAll('#ovr button')].filter(b => b.offsetParent && __under(b.getBoundingClientRect().height, 44)).map(b => b.textContent.trim()));
  ok(small.length === 0, 'every control in the sign-in box is at least 44px tall', small);
  await ph.page.fill('#ovr input[type="password"]', 'correct horse battery');
  const r = await ph.page.evaluate(async () => { const i = document.querySelector('#ovr input[type="password"]'); i.focus(); i.setSelectionRange(7, 7);
    const b = [...document.querySelectorAll('#ovr button')].find(x => x.getAttribute('aria-pressed') != null); b.click(); await new Promise(x => setTimeout(x, 100));
    return { type: i.type, pressed: b.getAttribute('aria-pressed'), label: b.textContent.trim(), caret: i.selectionStart }; });
  ok(r.type === 'text' && r.pressed === 'true' && r.label === 'Hide', 'Show becomes Hide, and says it is pressed', r);
  ok(r.caret === 7, 'and the cursor stays where it was', r.caret);
  ok(ph.errors.length === 0, 'no page errors on the sign-in box', ph.errors.slice(0, 3));
  await ph.close();
}

section('A199: every dialog close is a 44px box inside its panel, with a mouse too');
{
  const res = [];
  for (const fn of ['openWhatsNew', 'openCalendarFeeds', 'openStatusPanel', 'openHistoryImport']) {
    res.push(await app.page.evaluate(async f => {
      try { closeOvr(); } catch (e) {}
      if (typeof window[f] !== 'function') return { f, missing: true };
      try { window[f](); } catch (e) { return { f, threw: String(e) }; }
      await new Promise(x => setTimeout(x, 400));
      /* A window grows into place as it opens. On a busy machine 400 ms is still inside that, and 44 reads as 43. */
      await Promise.all(document.getElementById('ovr').getAnimations({ subtree: true }).filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
      const b = [...document.querySelectorAll('#ovr button')].find(x => x.offsetParent && (/^(close|dismiss)/i.test(x.getAttribute('aria-label') || '') || /^[×✕]$/.test(x.textContent.trim())));
      if (!b) return { f, none: true };
      const r = b.getBoundingClientRect(), p = (b.closest('[role="dialog"]') || document.querySelector('#ovr > *')).getBoundingClientRect();
      return { f, w: Math.round(r.width), h: Math.round(r.height), small: __under(r.width, 44) || __under(r.height, 44), out: __under(r.left, p.left) || __over(r.right, p.right) || __under(r.top, p.top) };
    }, fn));
  }
  await app.page.evaluate(() => { try { closeOvr(); } catch (e) {} });
  const bad = res.filter(x => !x.f || x.missing || x.threw || x.none || x.small || x.out);
  ok(bad.length === 0, 'What’s New, calendar feeds, status and import closes are 44px and inside their panel', res);
}

section('A206: a destructive confirmation names its action, and a double click is not a yes');
{
  const page = app.page;
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} window.__cfm = 'open'; _askDestructive('Delete this job?', 'It stops running.', 'Delete job').then(v => { window.__cfm = v; }); });
  await page.waitForSelector('#cfm-yes');
  const label = await page.evaluate(() => document.getElementById('cfm-yes').textContent);
  const b = await page.evaluate(() => { const r = document.getElementById('cfm-yes').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(b.x, b.y);                       // the second half of a double click, straight away
  await page.waitForTimeout(80);
  const early = await page.evaluate(() => ({ v: window.__cfm, open: !!document.getElementById('cfm-yes') }));
  ok(label === 'Delete job', 'the button says what it does', label);
  ok(early.v === 'open' && early.open, 'a click the moment it opens does nothing', early);
  await page.waitForTimeout(450);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(80);
  ok(await page.evaluate(() => window.__cfm) === true, 'a click after that is a yes', await page.evaluate(() => window.__cfm));
}

section('A201: on a notched phone a dialog’s close and its last control clear the notch and the home bar');
{
  const ph = await bootApp({ viewport: { width: 390, height: 664 } });
  await ph.page.route(/amv\.homes/, r => r.abort());
  const cdp = await ph.page.context().newCDPSession(ph.page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
  const res = [];
  for (const f of ['openWhatsNew', 'openJobHunt', 'openTerms', 'createWorkspaceModal']) {
    res.push(await ph.page.evaluate(async f => {
      try { closeOvr(); } catch (e) {}
      document.getElementById('cookie-consent-banner')?.remove();
      if (typeof window[f] !== 'function') return { f, missing: true };
      try { await window[f](); } catch (e) { return { f, threw: String(e) }; }
      await new Promise(x => setTimeout(x, 700));
      const ovr = document.getElementById('ovr'); if (!ovr.firstElementChild) return { f, nothing: true };
      const sc = [ovr, ...ovr.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY));
      const ctl = [...ovr.querySelectorAll('button,a[href],input,select,textarea')].filter(e => e.offsetParent);
      const close = ctl.find(x => /^(close|dismiss)/i.test(x.getAttribute('aria-label') || '') || /^[×✕]$/.test(x.textContent.trim()));
      sc.forEach(e => e.scrollTop = 0); await new Promise(x => setTimeout(x, 50));
      const top = close ? close.getBoundingClientRect().top : 999;
      sc.forEach(e => e.scrollTop = 1e6); await new Promise(x => setTimeout(x, 50));
      const outer = ctl.filter(e => !sc.some(s => s !== ovr && s !== ovr.firstElementChild && s.contains(e)));
      const bottom = outer.length ? Math.max(...outer.map(e => e.getBoundingClientRect().bottom)) : 0;
      return { f, top: Math.round(top), bottom: Math.round(bottom), under: __under(top, 47), onBar: __over(bottom, innerHeight - 34) };
    }, f));
  }
  const bad = res.filter(x => x.missing || x.threw || x.nothing || x.under || x.onBar);
  ok(bad.length === 0, 'What’s New, Job Hunt, Terms, Cowork and New project clear a 47px notch and a 34px home bar', res);
  await ph.close();
}

section('A209: the analytics choice is one answer, kept apart from what is required, and readable on a phone');
{
  const ph = await bootApp({ viewport: { width: 320, height: 700 } });
  const p = ph.page;
  await p.route(/amv\.homes/, r => r.abort());
  await p.evaluate(() => { localStorage.removeItem('amv_cookie_consent'); document.getElementById('cookie-consent-banner')?.remove(); _initCookieConsent(); });
  await p.waitForSelector('#cc-decline');
  const look = await p.evaluate(() => [...document.querySelectorAll('#cookie-consent-banner .cc-actions button')].map(b => ({ t: b.textContent.trim(), small: __under(b.getBoundingClientRect().height, 44), cut: __over(b.scrollWidth, b.clientWidth + 1) })));
  ok(look.length === 3 && look.every(b => !b.small && !b.cut), 'at 320px each option is a whole word on a 44px button', look);
  /* German's words are half as long again: "Nur notwendige", "Alle akzeptieren" stood past the edge and cut the sentence with them. */
  const de = await p.evaluate(async () => { await _setLanguage('de'); document.getElementById('cookie-consent-banner')?.remove(); _initCookieConsent(); await new Promise(r => setTimeout(r, 500)); const out = [...document.querySelectorAll('#cookie-consent-banner .cc-text, #cookie-consent-banner button')].filter(e => e.getBoundingClientRect().right > innerWidth - 8).map(e => e.textContent.slice(0, 20)); const said = document.getElementById('cc-accept').textContent; await _setLanguage('en'); document.getElementById('cookie-consent-banner')?.remove(); _initCookieConsent(); await new Promise(r => setTimeout(r, 300)); return { out, said }; });
  ok(!de.out.length && de.said !== 'Accept all', 'nor past the edge in German', de);
  await p.click('#cc-decline');
  const sent = await p.evaluate(async () => {
    saveStr('amv_analytics_endpoint', 'https://beacon.invalid/b'); window.__beacons = 0;
    navigator.sendBeacon = () => { window.__beacons++; return true; };
    track('test_event');
    S.settingsPane = 'privacy'; setTab('settings');
    for (let i = 0; i < 40 && !document.getElementById('prv-analytics'); i++) await new Promise(x => setTimeout(x, 100));
    const sw = document.getElementById('prv-analytics');
    const shownOff = sw && !sw.checked;
    const before = window.__beacons;
    sw.checked = true; sw.dispatchEvent(new Event('change', { bubbles: true }));
    track('test_event');
    return { before, shownOff, consent: (_cookieConsent() || {}).analytics, after: window.__beacons };
  });
  ok(sent.before === 0, 'after Essential only, nothing is sent', sent);
  ok(sent.shownOff === true, 'and Privacy shows analytics off - the same answer', sent);
  ok(sent.consent === true && sent.after === 1, 'turning it on there is the same answer as Accept, and only then is anything sent', sent);
  await ph.close();
}

section('A208: the Terms, Privacy Policy and Usage Policy read as documents');
{
  const res = [];
  for (const f of ['openTerms', 'openPrivacy', 'openUsage']) {
    res.push(await app.page.evaluate(async f => {
      try { closeOvr(); } catch (e) {}
      await window[f](); for (let i = 0; i < 30 && !document.querySelector('#ovr .ts'); i++) await new Promise(x => setTimeout(x, 100));
      const box = document.querySelector('#ovr .ts'); if (!box) return { f, none: true };
      const cs = getComputedStyle(box), h = getComputedStyle(box.querySelector('h4'));
      const font = parseFloat(cs.fontSize), head = parseFloat(h.fontSize), lh = parseFloat(cs.lineHeight) / font;
      return { f, font, head, win: Math.round(box.clientHeight), type: !__under(font, 14) && __over(head, font) && !__under(lh, 1.5), grows: !__under(box.clientHeight, Math.min(500, innerHeight - 300)) };
    }, f));
  }
  await app.page.evaluate(() => { try { closeOvr(); } catch (e) {} });
  ok(res.every(r => !r.none && r.type), 'body text at least 14px, headings larger than it, line height at least 1.5', res);
  ok(res.every(r => !r.none && r.grows), 'and the reading window grows with the screen', res);
}

section('A203: a menu opens against the button that opened it, on screen, at desktop and phone width');
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const ph = await bootApp({ viewport: { width: w, height: h }, tab: 'chat' });
  await ph.page.route(/amv\.homes/, r => r.abort());
  await ph.page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  const res = [];
  for (const [sel, menu] of [['#nav-av', '.prof-menu'], ['#att-btn', '.ctxm'], ['#notif-btn', '.ntf-panel']]) {
    await ph.page.click(sel); await ph.page.waitForTimeout(400);
    res.push(await ph.page.evaluate(([sel, menu]) => {
      const t = document.querySelector(sel).getBoundingClientRect();
      const m = [...document.querySelectorAll(menu)].find(x => __over(x.getBoundingClientRect().height, 20));
      if (!m) return { sel, none: true };
      const r = m.getBoundingClientRect();
      const gap = Math.min(Math.abs(r.top - t.bottom), Math.abs(t.top - r.bottom));
      const lined = __over(Math.min(r.right, t.right) - Math.max(r.left, t.left), 0);
      const on = !__under(r.left, 0) && !__over(r.right, innerWidth) && !__under(r.top, 0) && !__over(r.bottom, innerHeight);
      return { sel, gap: Math.round(gap), near: !__over(gap, 16), lined, on };
    }, [sel, menu]));
    await ph.page.keyboard.press('Escape'); await ph.page.waitForTimeout(200);
    await ph.page.evaluate(() => { try { closeOvr(); } catch (e) {} document.querySelectorAll('.ctxm').forEach(m => m.remove()); });
  }
  ok(res.every(r => !r.none && r.near && r.lined && r.on), w + 'px: account, attach and notification menus sit against their button and on screen', res);
  await ph.close();
}

section('A205: the same notice shows once, and no more than three compete');
{
  const r = await app.page.evaluate(async () => {
    const wrap = document.getElementById('toast-wrap'); [...wrap.children].forEach(x => x.remove());
    let said = 0; const real = window.announce; window.announce = () => { said++; };
    for (let i = 0; i < 5; i++) toast('Could not save. Try again.', 'error', 4000);
    const copies = [...wrap.children].filter(x => /Could not save/.test(x.textContent)).length, saidOnce = said;
    toastAction('Deleted', 'Undo', () => {}, 4000);
    toast('One', 'info', 4000); toast('Two', 'info', 4000); toast('Three', 'success', 4000);
    await new Promise(x => setTimeout(x, 300));
    const live = [...wrap.children].map(x => x.textContent);
    window.announce = real; [...wrap.children].forEach(x => x.remove());
    return { copies, said: saidOnce, live };
  });
  ok(r.copies === 1 && r.said === 5, 'five presses of a failing button: one notice on screen, and each press is still heard', r);
  ok(r.live.length === 3 && r.live.some(t => /Undo/.test(t)), 'at most three at once, and the one with Undo is kept', r.live);
}

section('A204: every dialog’s primary action is the one primary blue');
{
  const colours = {};
  for (const f of ['openStatusPanel', 'openTerms', 'openPrivacy', 'openJobHunt', 'createWorkspaceModal', 'openUsage']) {
    const got = await app.page.evaluate(async f => {
      try { closeOvr(); } catch (e) {}
      if (typeof window[f] !== 'function') return ['missing ' + f];
      await window[f](); await new Promise(x => setTimeout(x, 700));
      return [...document.querySelectorAll('#ovr .bp')].filter(b => b.offsetParent).map(b => getComputedStyle(b).backgroundColor);
    }, f);
    for (const c of got) (colours[c] = colours[c] || []).push(f);
  }
  await app.page.evaluate(() => { try { closeOvr(); } catch (e) {} });
  const accent = await app.page.evaluate(() => { const b = document.createElement('button'); b.className = 'btn bp'; document.body.appendChild(b); const c = getComputedStyle(b).backgroundColor; b.remove(); return c; });
  ok(Object.keys(colours).length === 1 && colours[accent], 'one colour for every primary button, and it is the product’s own', colours);
}

section('A207: a list on its way is drawn as rows where the rows will be, and the box barely moves when they arrive');
{
  const r = await app.page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const was = { live: Object.getOwnPropertyDescriptor(AMV_API, 'live'), has: Object.getOwnPropertyDescriptor(AMV_API, 'hasSession'), f: AMV_API._fetch };
    let release; const held = new Promise(x => { release = x; });
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    AMV_API._fetch = async () => { await held; return new Response(JSON.stringify({ ok: true, items: [1, 2, 3].map(i => ({ id: 'c' + i, title: 'Conversation ' + i, createdAt: Date.now(), views: i })) })); };
    const p = openSharedChatsManager(); await new Promise(x => setTimeout(x, 150));
    const box = () => document.querySelector('#ovr .ob').getBoundingClientRect().height;
    const wait = document.querySelector('#shr-body .dlg-wait');
    const out = { rows: wait ? wait.querySelectorAll('.skel:not(.dlg-wait-l)').length : 0, says: wait && wait.getAttribute('role') === 'status' && /Loading/.test(wait.textContent), h0: Math.round(box()) };
    release(); await p; await new Promise(x => setTimeout(x, 150));
    out.h1 = Math.round(box()); out.done = !document.querySelector('#shr-body .dlg-wait');
    Object.defineProperty(AMV_API, 'live', was.live); Object.defineProperty(AMV_API, 'hasSession', was.has); AMV_API._fetch = was.f; try { closeOvr(); } catch (e) {}
    out.close = !__over(Math.abs(out.h1 - out.h0), 120);
    return out;
  });
  ok(r.rows === 3 && r.says, 'while it loads: three placeholder rows, and a screen reader hears Loading', r);
  ok(r.done && r.close, 'when three conversations arrive the rows are gone and the box moves under 120px', r);
}

section('A212: a revoked link stays in the list saying when, and the words are what is true');
{
  const r = await app.page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const was = { live: Object.getOwnPropertyDescriptor(AMV_API, 'live'), has: Object.getOwnPropertyDescriptor(AMV_API, 'hasSession'), f: AMV_API._fetch };
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    let said = '';
    const realToast = window.toast; window.toast = (m) => { said = m; };
    AMV_API._fetch = async (path) => new Response(JSON.stringify(/revoke/.test(path)
      ? { ok: true, at: Date.UTC(2026, 11, 21, 15, 4), settles: 60 }
      : { ok: true, items: [{ id: 'c1', title: 'Budget plan', url: 'https://x.test/c/c1' }] }));
    await openSharedChatsManager();
    document.querySelector('.shr-rev').click();
    for (let i = 0; i < 30 && !document.querySelector('.shr-gone'); i++) await new Promise(x => setTimeout(x, 50));
    const row = document.querySelector('.shr-item');
    const out = { kept: !!row, gone: !!document.querySelector('.shr-gone'), note: (document.querySelector('.shr-gone-s') || {}).textContent || '', button: !!document.querySelector('.shr-rev'), said };
    window.toast = realToast; Object.defineProperty(AMV_API, 'live', was.live); Object.defineProperty(AMV_API, 'hasSession', was.has); AMV_API._fetch = was.f;
    try { closeOvr(); } catch (e) {}
    return out;
  });
  ok(r.kept && r.gone && !r.button && /^Revoked at .+no longer shared - within a minute everywhere\.$/.test(r.note), 'the row stays, marked revoked, with the time and what a visitor now sees', r);
  ok(/within a minute/.test(r.said) && !/no longer works/.test(r.said), 'and the notice does not claim it stopped this instant', r.said);
}

section('A220: before a refund, the owner is shown the charge, its invoice, earlier refunds and that nothing has moved yet');
{
  const q = await app.page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    await _lazyLoad('admin.js', () => typeof _admRefundsLoad === 'function');
    _setAdminToken('owner-token');
    const realBase = loadStr('amv_api_base'); saveStr('amv_api_base', 'https://backend.example.workers.dev');
    const realFetch = window.fetch;
    window.fetch = async (u, o) => /\/v1\/admin\/refunds$/.test(String(u)) ? new Response(JSON.stringify({ ok: true, requests: [
      { id: 'rr_0000000b', email: 'payer@x.com', at: Date.UTC(2026, 11, 20), status: 'open', reason: 'charged twice', usedPercent: 60, amount: 15, currency: 'USD',
        paidAt: Date.UTC(2026, 11, 18), invoice: 'in_1Q2w', prior: [{ kind: 'approved', at: Date.UTC(2026, 10, 5) }, { kind: 'declined', at: Date.UTC(2026, 11, 1) }] }] })) : realFetch(u, o);
    const box = document.createElement('div'); box.id = 'adm-rf'; document.body.appendChild(box);
    await _admRefundsLoad();
    box.querySelector('[data-rf-approve]').click();
    await new Promise(x => setTimeout(x, 200));
    const text = (document.getElementById('ovr') || {}).textContent.replace(/\s+/g, ' ');
    const yes = (document.getElementById('cfm-yes') || {}).textContent;
    try { closeOvr(); } catch (e) {}
    box.remove(); window.fetch = realFetch; _setAdminToken(''); saveStr('amv_api_base', realBase || '');
    return { text, yes };
  });
  ok(/\$15\.00/.test(q.text) && /payer@x\.com/.test(q.text) && /in_1Q2w/.test(q.text), 'it names the amount, the account and the invoice', q.text);
  ok(/a refund you approved/.test(q.text) && /a request you declined/.test(q.text) && /Nothing has been refunded for this request yet/.test(q.text), 'and the earlier refunds, and that nothing has moved yet', q.text);
  ok(/\$15\.00/.test(q.yes || ''), 'the button says the amount it sends', q.yes);
}

section('A218: the operator’s system status is a live, timed check, and a missing answer never reads as healthy');
{
  const OWNER = 'operator@example.com';
  const op = await bootApp({ tab: 'chat', ownerEmail: OWNER, blockServiceWorkers: true, apiBase: 'https://backend.example.workers.dev', user: { name: 'Op', email: OWNER, ini: 'O' } });
  await op.page.route(/amv\.homes/, r => r.abort());
  let answer = { schema: 1, ready: false, ts: Date.UTC(2026, 11, 21, 15, 4, 5), checks: { kv: { ok: true, ms: 12 }, counter: { ok: false, ms: 3000, why: 'timed out after 3000ms' } } };
  await op.page.route(/\/v1\/health\/ready$/, r => answer ? r.fulfill({ status: answer.ready ? 200 : 503, contentType: 'application/json', body: JSON.stringify(answer) }) : r.abort());
  await op.page.route(/backend\.example\.workers\.dev\/(?!v1\/health\/ready)/, r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"no"}' }));
  await op.page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('admin'); });
  await op.page.waitForFunction(() => typeof window.renderAdminView === 'function' && !!document.getElementById('adm-body'), null, { timeout: 15000 });
  const read = () => op.page.evaluate(async () => {
    document.querySelector('[data-atab="infra"]').click();
    for (let i = 0; i < 40 && !/Answered|Did not answer|Failed/.test((document.getElementById('adm-health') || {}).textContent || ''); i++) await new Promise(x => setTimeout(x, 100));
    return { card: ((document.getElementById('adm-health') || {}).textContent || '').replace(/\s+/g, ' '), page: document.getElementById('adm-body').textContent.replace(/\s+/g, ' ') };
  });
  let r = await read();
  ok(/Store\s*Answered in 12 ms/.test(r.card) && /Usage counter\s*Failed: timed out/.test(r.card) && /Not ready - checked by the server at/.test(r.card), 'each probe as measured, a failed one named, and when the server checked', r.card);
  ok(!/Operational|Armed|running clean/.test(r.page), 'no fixed green badge and no all-clear that nothing checked', r.page.slice(0, 300));
  answer = null;
  r = await read();
  ok(/Server\s*Did not answer/.test(r.card) && /Asked at/.test(r.card), 'no answer reads as no answer, with the time it was asked', r.card);
  await op.close();
}

section('A149: an answer’s actions are reachable by touch and by keyboard, with More holding the rest on a phone');
{
  const seed = (p) => p.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    const c = newConvObj('T'); c.msgs = [{ r: 'u', c: 'Explain tides' }, { r: 'a', c: 'Tides are caused by the moon.', model: S.model }, { r: 'u', c: 'more' }, { r: 'a', c: 'Second answer about the sun.', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); await new Promise(x => setTimeout(x, 500));
  });
  const shown = (p) => p.evaluate(() => [...document.querySelectorAll('#cm .mr')].filter(r => r.querySelector('.macts')).map(r => {
    const b = r.querySelector('.macts .mact'); let o = 1, e = b; while (e) { o *= +getComputedStyle(e).opacity; e = e.parentElement; }
    const q = b.getBoundingClientRect(); return __over(q.height, 0) && o > 0.5; }));
  const ph = await bootApp({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ph.page.route(/amv\.homes/, r => r.abort());
  await seed(ph.page);
  const before = await shown(ph.page);
  const answers = await ph.page.evaluate(() => [...document.querySelectorAll('#cm .mr')].map((r, i) => r.querySelector('.macts') ? i : -1).filter(i => i >= 0));
  const box = await (await ph.page.$$('#cm .mr'))[answers[0]].$('.mb');
  await box.tap(); await ph.page.waitForTimeout(250);
  const tapped = await shown(ph.page);
  const more = await ph.page.evaluate(() => { const r = document.querySelector('#cm .mr.mr-last'); const m = [...r.querySelectorAll('.mact')].find(b => /More/.test(b.getAttribute('aria-label') || b.textContent)); return !!m; });
  ok(before[0] === false && before[before.length - 1] === true, 'phone: the latest answer shows its actions, an older one keeps them tucked away', before);
  ok(tapped[0] === true, 'phone: tapping the older answer brings its actions out', tapped);
  ok(more, 'phone: and More holds the rest', more);
  await ph.close();
  const dk = await bootApp({ viewport: { width: 1280, height: 800 } });
  await dk.page.route(/amv\.homes/, r => r.abort());
  await seed(dk.page);
  const kb = await dk.page.evaluate(async () => {
    const row = [...document.querySelectorAll('#cm .mr')].find(r => r.querySelector('.macts') && !r.classList.contains('mr-last'));
    const b = row.querySelector('.macts .mact'); b.focus(); await new Promise(x => setTimeout(x, 250));
    let o = 1, e = b; while (e) { o *= +getComputedStyle(e).opacity; e = e.parentElement; }
    return { focused: document.activeElement === b, visible: o > 0.5 };
  });
  ok(kb.focused && kb.visible, 'desktop: a keyboard reaching an older answer’s action sees it', kb);
  await dk.close();
}

section('A147: finished, stopped, broken and cut-short answers each read differently, and the unfinished one continues');
{
  const r = await app.page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const lineOf = (msgs) => { const c = newConvObj('End states'); c.msgs = msgs; S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
      const rows = [...document.querySelectorAll('#cm .mr')]; const last = rows[rows.length - 1];
      const cut = last.querySelector('.ai-cut'); return { said: cut ? cut.textContent.replace(/\s+/g, ' ').trim() : '', cont: !!last.querySelector('[data-action="continue-ai"]') }; };
    const q = { r: 'u', c: 'Tell me about tides' };
    const out = {
      done: lineOf([q, { r: 'a', c: 'Tides follow the moon.', model: S.model }]),
      stopped: lineOf([q, { r: 'a', c: 'Tides follow the moon, and', model: S.model, _stopped: true }]),
      broken: lineOf([q, { r: 'a', c: 'Tides follow the moon, and', model: S.model, _interrupted: 'network' }]),
      capped: lineOf([q, { r: 'a', c: 'Tides follow the moon, and', model: S.model, _more: 'max_tokens' }]),
    };
    let sent = ''; const real = window.sendMsg; window.sendMsg = (o) => { sent = (o && o._text) || ''; };
    lineOf([q, { r: 'a', c: 'Tides follow the moon, and', model: S.model, _stopped: true }]);
    { const rows = [...document.querySelectorAll('#cm .mr')], b = rows[rows.length - 1].querySelector('[data-action="continue-ai"]'); if (b) b.click(); else sent = 'no Continue button'; }
    window.sendMsg = real; out.sent = sent;
    return out;
  });
  ok(r.done.said === '' && !r.done.cont, 'a finished answer carries no note', r.done);
  ok(/^You stopped this answer here\./.test(r.stopped.said) && r.stopped.cont, 'a stopped one says the person stopped it, with Continue', r.stopped);
  ok(/connection dropped/.test(r.broken.said) && /reached the most AMV writes in one reply/.test(r.capped.said) && r.capped.cont, 'a broken one and a cut-short one each say their own reason, and the cut-short one continues', { broken: r.broken.said, capped: r.capped });
  ok(/Continue exactly where you stopped/.test(r.sent), 'Continue on the stopped answer asks for the rest in the same chat', r.sent);
}

section('A151: the picker says which plan an engine needs, and which one is chosen');
{
  const look = () => app.page.evaluate(async () => {
    document.querySelectorAll('.model-picker').forEach(m => m.remove());
    document.getElementById('inp-mdl-btn').click(); await new Promise(x => setTimeout(x, 300));
    const m = document.querySelector('.model-picker');
    const out = { role: m.getAttribute('role'), items: [...m.querySelectorAll('[data-mk]')].map(b => ({ k: b.dataset.mk, role: b.getAttribute('role'), on: b.getAttribute('aria-checked'), needs: (b.querySelector('.mp-plan') || {}).textContent || '' })) };
    m.remove(); return out;
  });
  const free = await look();
  const tagged = free.items.filter(i => i.needs).map(i => i.k).sort().join(',');
  ok(free.role === 'menu' && free.items.every(i => i.role === 'menuitemradio') && free.items.filter(i => i.on === 'true').length === 1, 'a menu of choices, exactly one of them checked', free.items.map(i => i.k + ':' + i.on));
  ok(tagged === 'coding,smart,swift' && free.items.filter(i => i.needs).every(i => i.needs === 'Needs Pro'), 'on Free, Swift, Forge and Apex say they need Pro; Auto, Pulse and Core say nothing', free.items.map(i => i.k + ':' + i.needs));
  await app.page.evaluate(() => { window.__vp = window.verifiedPlan; window.verifiedPlan = () => 'pro'; });
  const pro = await look();
  await app.page.evaluate(() => { window.verifiedPlan = window.__vp; delete window.__vp; });
  ok(pro.items.every(i => !i.needs), 'on Pro nothing is tagged', pro.items.filter(i => i.needs).map(i => i.k));
}

section('A193: a long translated “Forgot password?” wraps inside the box at 320px instead of being cut');
{
  const ph = await bootApp({ viewport: { width: 320, height: 700 }, user: null });
  await ph.page.route(/amv\.homes/, r => r.abort());
  const r = await ph.page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    openAuth('login'); for (let i = 0; i < 30 && !document.getElementById('auth-forgot'); i++) await new Promise(x => setTimeout(x, 100));
    const b = document.getElementById('auth-forgot'); if (!b) return { none: true };
    b.textContent = 'Passwort vergessen? Wir senden Ihnen sofort einen Link zum Zurücksetzen per E-Mail';
    const q = b.getBoundingClientRect(), box = b.closest('.ob, [role=dialog]').getBoundingClientRect();
    return { cut: __over(b.scrollWidth, b.clientWidth + 1), out: __over(q.right, box.right + 1) || __under(q.left, box.left - 1), lines: Math.round(q.height / parseFloat(getComputedStyle(b).lineHeight || '18')), small: __under(q.height, 44) };
  });
  ok(!r.none && !r.cut && !r.out && !r.small, 'an 80-character label stays whole, inside the box, and still a 44px target', r);
  await ph.close();
}

section('A198: the expired reset page’s button lands on “Forgot password”');
{
  const fg = await bootApp({ user: null, query: '?forgot=1' });
  await fg.page.route(/amv\.homes/, r => r.abort());
  const r = await fg.page.evaluate(async () => {
    for (let i = 0; i < 40 && !/reset|Forgot/i.test((document.getElementById('ovr') || {}).textContent || ''); i++) await new Promise(x => setTimeout(x, 100));
    return { ovr: ((document.getElementById('ovr') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 160), field: !!document.querySelector('#ovr input[type="email"]'), url: location.search };
  });
  ok(/reset|Forgot/i.test(r.ovr) && r.field, 'it opens asking for the email to send a new link to', r);
  ok(!/forgot/.test(r.url), 'and the address is tidied', r.url);
  await fg.close();
}

section('A187: Help explains memory, chat history, a temporary chat and a project side by side');
{
  await app.page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('help'); });
  await app.page.waitForSelector('#faq-search', { timeout: 15000 });
  await app.page.fill('#faq-search', 'temporary');
  await app.page.waitForTimeout(400);
  const found = await app.page.evaluate(() => document.getElementById('vc').innerText.replace(/\s+/g, ' '));
  ok(/difference between memory, chat history, a temporary chat and a project/i.test(found), 'searching "temporary" finds the answer', found.slice(0, 200));
  const all = await app.page.evaluate(() => document.getElementById('vc').textContent.replace(/\s+/g, ' '));
  ok(/temporary chat is not saved and adds nothing to memory/i.test(all), 'and it says a temporary chat is not saved and adds nothing to memory', all.slice(0, 300));
  await app.page.evaluate(() => setTab('chat'));
}

section('A182: an address that is not a page says so, and a Help search that finds nothing offers a way on');
{
  const said = async (query) => {
    const a = await bootApp({ query });
    await a.page.route(/amv\.homes/, r => r.abort());
    const out = await a.page.evaluate(async () => { await new Promise(x => setTimeout(x, 900));
      return { toast: [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent).join(' | '), path: location.pathname, tab: S.tab }; });
    await a.close(); return out;
  };
  const bad = await said('/no-such-place-here');
  ok(/There is no page at “no-such-place-here”, so this is Chat/.test(bad.toast) && bad.path === '/', 'a mistyped address is named, Chat opens, and the address is tidied', bad);
  const good = await said('/plans');
  ok(!/There is no page/.test(good.toast), 'a real page’s address raises no notice (the harness then opens Chat itself)', good);
  await app.page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('help'); });
  await app.page.waitForSelector('#faq-search', { timeout: 15000 });
  await app.page.fill('#faq-search', 'zzqx flurbington');
  await app.page.waitForTimeout(400);
  const h = await app.page.evaluate(() => { const v = document.getElementById('vc'); return { text: v.innerText.replace(/\s+/g, ' '), ask: [...v.querySelectorAll('button')].some(b => b.offsetParent && /Ask AMV/.test(b.textContent)) }; });
  ok(/No answer matches that\. Try a different word/.test(h.text) && h.ask, 'Help with no match says so and offers to ask AMV', h.text.slice(0, 160));
  await app.page.evaluate(() => setTab('chat'));
}

section('A191: a skill turns on from its whole row, and says on its own whether it is always on');
{
  const sk = await bootApp({ tab: 'chat', user: { name: 'Kai', email: 'kai@example.com', ini: 'K' } });
  const p = sk.page;
  await p.route(/amv\.homes/, r => r.abort());
  await p.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); goSettings('skills'); });
  await p.waitForSelector('#sk-add', { timeout: 8000 });
  await p.fill('#sk-name', 'Legal tone');
  await p.fill('#sk-instr', 'Write formally and cite the clause you rely on.');
  await p.click('#sk-add');
  await p.waitForTimeout(300);
  const id = await p.evaluate(() => _loadSkills()[0].id);
  const before = await p.evaluate((id) => document.querySelector('[data-sktoggle="' + id + '"]').checked, id);
  await p.click('.skill-row .skill-desc');
  await p.waitForTimeout(250);
  const r = await p.evaluate((id) => { const cb = document.querySelector('[data-sktoggle="' + id + '"]'); const row = cb.closest('.skill-row');
    return { on: cb.checked, label: cb.getAttribute('aria-label'), mode: (row.querySelector('.skill-mode') || {}).textContent || '', ver: (row.querySelector('.skill-ver') || {}).textContent || '' }; }, id);
  ok(before === false && r.on === true, 'pressing the skill’s description turns it on, not only the small switch', { before, after: r.on });
  ok(r.mode === 'Always on' && r.ver === 'v1' && r.label === 'Legal tone - Always on', 'its mode is a tag of its own, apart from the version, and the switch is named with it', r);
  await p.click('.skill-row [data-skedit]');
  await p.waitForTimeout(250);
  const still = await p.evaluate((id) => (document.querySelector('[data-sktoggle="' + id + '"]') || {}).checked, id);
  ok(still !== false, 'pressing Edit does not flip it', still);
  await sk.close();
}

section('A174: every See all on Tasks is a full-size target that names its category');
{
  const tk = await bootApp({ viewport: { width: 1280, height: 844 }, tab: 'tasks' });
  await tk.page.route(/amv\.homes/, r => r.abort());
  await tk.page.waitForFunction(() => document.querySelectorAll('.tk2-all').length > 0, null, { timeout: 15000 });
  const r = await tk.page.evaluate(() => [...document.querySelectorAll('.tk2-all')].filter(b => b.offsetParent).map(b => ({ label: b.getAttribute('aria-label') || '', small: __under(b.getBoundingClientRect().height, 44) })));
  ok(r.length >= 4 && r.every(b => !b.small), 'each one is at least 44px tall with a mouse', r.filter(b => b.small).length);
  ok(r.every(b => /^See all [\d,.]+ in \S/.test(b.label)), 'and each one is announced with its category, not only a number', r.slice(0, 3).map(b => b.label));
  await tk.close();
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold') > 0) process.exitCode = 1;
done();

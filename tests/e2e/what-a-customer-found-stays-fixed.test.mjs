/* WHAT A CUSTOMER FOUND STAYS FIXED (customer walk, Dec 20).

   A walk through every screen, dialog and journey as a customer, in a real
   browser with no server connected, found four things that were not true or
   not what a customer expects:
     · the status panel said "All systems operational" while chat answered
       "AMV isn't connected yet";
     · Enter in Studio's new-design box only added a line, where Chat and
       Coding send;
     · Connections with nothing to offer was an empty page, with no reason;
     · lists that come from AMV's server said "check your connection" when
       there is no server at all. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_plan', 'elite'); });

section('The status panel asks what chat asks');
{
  const r = await page.evaluate(async () => {
    const ready = _aiBackendReady();
    openStatusPanel(); await new Promise(x => setTimeout(x, 600));
    const out = { ready, head: (document.getElementById('st-head-txt') || {}).textContent, chat: [...document.querySelectorAll('.st-svc')].map(x => x.textContent.replace(/\s+/g, ' ').trim()) };
    closeStatusPanel(); return out;
  });
  ok(!r.ready && r.head === 'AMV is not connected yet', 'with no server and no engine, it says AMV is not connected yet', r);
  ok(r.chat.some(x => /AMV chat & agents\s*Not connected/.test(x)) && !r.chat.some(x => /Operational/.test(x)), 'and chat is listed as not connected, not operational', r.chat);
}

section('Enter starts a design in Studio, as it sends in Chat and Coding');
{
  await page.evaluate(() => window._wsNew('studio'));
  await page.waitForSelector('#dsn-prompt', { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const asked = []; const real = window._studioCreate; window._studioCreate = (v) => asked.push(v);
    const t = document.getElementById('dsn-prompt'); t.value = 'A poster for a jazz night'; t.focus();
    t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
    const afterShift = asked.length;
    t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    window._studioCreate = real;
    return { afterShift, asked };
  });
  ok(r.afterShift === 0, 'Shift+Enter does not start it', r);
  ok(r.asked.length === 1 && r.asked[0] === 'A poster for a jazz night', 'Enter starts the design with what was typed', r.asked);
}

section('A search that finds nothing says so, and offers the way back');
{
  await page.evaluate(() => setTab('integrations'));
  await page.waitForSelector('#int-q', { timeout: 15000 });
  await page.fill('#int-q', 'gmail'); await page.waitForTimeout(500);
  const t = await page.evaluate(() => (document.querySelector('.cnl-none') || {}).textContent || '');
  ok(/^Nothing called “gmail” can be connected yet\.Clear search$/.test(t), 'it names the search', t);
  await page.click('.cnl-none button'); const b = await page.evaluate(() => ({ v: document.getElementById('int-q').value, t: document.getElementById('int-catalog').textContent }));
  ok(b.v === '' && /not switched on here yet/.test(b.t), 'and with no server the page says that connecting is not switched on, rather than showing nothing', b);
}

section('No server is said as no server, not as a bad connection');
{
  const r = await page.evaluate(async () => {
    try { await openMailConnect(); } catch (e) {}
    await new Promise(x => setTimeout(x, 1200));
    const mail = ((document.getElementById('ovr') || {}).innerText || '').replace(/\s+/g, ' ');
    try { closeOvr(); } catch (e) {}
    try { await openEveryday(); } catch (e) {}
    await new Promise(x => setTimeout(x, 1500));
    const every = ((document.getElementById('ovr') || {}).innerText || '').replace(/\s+/g, ' ');
    try { closeOvr(); } catch (e) {}
    return { mail, every };
  });
  ok(/This needs AMV’s server, and this copy is not connected to one\./.test(r.mail) && !/Check your connection/.test(r.mail), 'the mailbox list says it needs the server', r.mail.slice(0, 200));
  ok(/This needs AMV’s server/.test(r.every), 'and so does Everyday life', r.every.slice(0, 200));
}

section('Hands-free voice mode is a dialog that Escape ends');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('chat'); });
  await page.waitForTimeout(500);
  await page.click('[aria-label="Hands-free voice mode"]');
  await page.waitForTimeout(800);
  const on = await page.evaluate(() => { const v = document.getElementById('voice-ov'); return { on: !!(v && v.classList.contains('on')), role: v && v.getAttribute('role'), modal: v && v.getAttribute('aria-modal'), focus: document.activeElement && document.activeElement.id }; });
  ok(on.on && on.role === 'dialog' && on.modal === 'true' && on.focus === 'voice-exit', 'it opens as a dialog, with the keyboard on End voice', on);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ on: !!document.querySelector('#voice-ov.on'), mode: typeof _voiceMode !== 'undefined' ? _voiceMode : null }));
  ok(!off.on && !off.mode, 'Escape ends voice mode and the screen is usable again', off);
}

section('Enter saves a typed dialog');
{
  const r = await page.evaluate(async () => { try { closeOvr(); } catch (e) {} const p = _showModalAsync({ title: 'Name it', body: '', placeholder: 'Name', defaultValue: '', okText: 'Save', cancelText: 'Cancel' }); await new Promise(x => setTimeout(x, 100)); const i = document.getElementById('modal-input'); i.value = 'Typed name'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return await Promise.race([p, new Promise(x => setTimeout(() => x('STILL OPEN'), 800))]); });
  ok(r === 'Typed name', 'typing and pressing Enter saves what was typed', r);
}

section('A project or design can be renamed, and the name stays');
{
  await page.evaluate(() => { const now = Date.now(); _SESSIONS = [{ id: 'sess_r', kind: 'dev', title: 'Make a gym site', updated: now, state: { log: [{ role: 'user', text: 'Make a gym site' }], project: { 'index.html': { content: '<h1>Gym</h1>' } }, activePath: 'index.html' } }, { id: 'sess_q', kind: 'studio', title: 'A poster', updated: now - 1, state: { artifacts: [{ id: 'a1', type: 'graphic', brief: 'A poster', html: '<h1>P</h1>', history: [{ brief: 'A poster', html: '<h1>P</h1>', ts: now }] }], activeId: 'a1' } }]; _persistSessions(); _WS_HOME.script = true; setTab('script'); renderBuildView(); });
  await page.waitForSelector('#vc [aria-label="More for Make a gym site"]', { timeout: 15000 });
  await page.click('#vc [aria-label="More for Make a gym site"]');
  await page.click('.ws-menu button:has-text("Rename")');
  await page.waitForSelector('#modal-input');
  await page.fill('#modal-input', 'Gym website'); await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.evaluate(() => _sessResume('sess_r')); await page.waitForTimeout(1500);
  await page.evaluate(() => _sessFlush('dev'));
  const t1 = await page.evaluate(() => (_SESSIONS.find(s => s.id === 'sess_r') || {}).title);
  ok(t1 === 'Gym website', 'the project keeps the name after it is opened and saved again', t1);
  await page.evaluate(() => { _WS_HOME.studio = true; setTab('studio'); renderBuildView(); });
  await page.waitForSelector('#vc [aria-label="More for A poster"]', { timeout: 15000 });
  await page.click('#vc [aria-label="More for A poster"]');
  const items = await page.evaluate(() => [...document.querySelectorAll('.ws-menu button')].map(b => b.textContent.trim()));
  ok(items.includes('Rename'), 'designs have Rename too', items);
  await page.click('.ws-menu button:has-text("Rename")');
  await page.waitForSelector('#modal-input');
  await page.fill('#modal-input', 'Jazz poster'); await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.evaluate(() => _sessResume('sess_q')); await page.waitForTimeout(1500);
  await page.evaluate(() => _sessFlush('studio'));
  const t2 = await page.evaluate(() => (_SESSIONS.find(s => s.id === 'sess_q') || {}).title);
  ok(t2 === 'Jazz poster', 'a design keeps the name after it is opened and saved again', t2);
  await page.evaluate(() => { _WS_HOME.studio = true; setTab('studio'); renderBuildView(); });
  await page.waitForSelector('#vc [aria-label="More for Jazz poster"]', { timeout: 15000 });
  await page.click('#vc [aria-label="More for Jazz poster"]');
  await page.evaluate(() => { window.__asked = ''; window.__rd = window.confirmDestructive; window.confirmDestructive = (a) => { window.__asked = a; }; });
  await page.click('.ws-menu button:has-text("Delete")');
  const asked = await page.evaluate(() => { const a = window.__asked; window.confirmDestructive = window.__rd; return a; });
  ok(asked === 'Delete this design?', 'deleting says what is deleted, not "session"', asked);
}

section('With no server, nothing claims to have been saved or connected');
{
  const r = await page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const said = []; const o = window.toast; window.toast = (m) => said.push(String(m));
    openTelegramConnect(); await new Promise(x => setTimeout(x, 500));
    document.getElementById('tg-go').click(); await new Promise(x => setTimeout(x, 800));
    const tg = { said: said.splice(0), err: (document.getElementById('tg-err') || {}).textContent || '', open: !!document.getElementById('tg-go') };
    try { closeOvr(); } catch (e) {}
    await openCalendarFeeds(); await new Promise(x => setTimeout(x, 500));
    const cal = (document.getElementById('ovr').innerText || '').replace(/\s+/g, ' ');
    try { closeOvr(); } catch (e) {}
    window.toast = o;
    let threw = ''; try { await AMV_API._fetch('/v1/anything', { method: 'POST', body: '{}' }); } catch (e) { threw = e.code; }
    return { tg, cal, threw };
  });
  ok(!r.tg.said.some(m => /connected/i.test(m)) && /not connected to a backend/.test(r.tg.err) && r.tg.open, 'Telegram does not say it connected, and says why', r.tg);
  ok(/This needs AMV’s server/.test(r.cal), 'the calendar list says it needs the server', r.cal.slice(0, 160));
  ok(r.threw === 'no_backend', 'a request with no server stops, rather than reaching the page’s own host', r.threw);
}

section('Handoff takes an email address or crew, and nothing else');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('handoff'); });
  await page.waitForSelector('#ho-title', { timeout: 15000 });
  await page.fill('#ho-title', 'Q3 intro'); await page.fill('#ho-to', 'not an email');
  await page.click('[data-dact="hoSend"]'); await page.waitForTimeout(600);
  const r = await page.evaluate(() => ({ err: [...document.querySelectorAll('.ho-err')].map(x => x.textContent).join(' '), saved: load('amv_handoffs_out') ? load('amv_handoffs_out').filter(x => x.title === 'Q3 intro').length : 0 }));
  ok(/not an email address/.test(r.err) && r.saved === 0, 'it says so, and nothing is saved', r);
  await page.fill('#ho-title', ''); await page.fill('#ho-to', '');
}

section('Help answers the questions people leaving ask, by their words');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('help'); });
  await page.waitForSelector('#faq-search', { timeout: 15000 });
  const shown = async (q) => { await page.fill('#faq-search', q); await page.waitForTimeout(250); return page.evaluate(() => [...document.querySelectorAll('.faq-item:not([hidden]) .faq-q')].map(x => x.textContent.trim())); };
  const del = await shown('delete my account');
  ok(del.some(q => /delete my account/i.test(q)), '"delete my account" finds the answer, not "no answer matches"', del);
  const cancel = await shown('cancel');
  ok(cancel.some(q => /cancel my subscription/i.test(q)), '"cancel" finds how to cancel a subscription', cancel);
  const two = await shown('refund days');
  ok(two.some(q => /refund/i.test(q)), 'words that are apart in the answer still find it', two);
  const none = await shown('zzqx');
  ok(none.length === 0 && await page.evaluate(() => !document.getElementById('faq-none').hidden), 'a word in no answer says so', none);
  const dev = await page.evaluate(() => FAQS.filter(f => /\bDev\b/.test(f.q + ' ' + f.a)).map(f => f.q));
  ok(dev.length === 0, 'no answer calls Coding "Dev"', dev);
  await page.fill('#faq-search', '');
}

section('The browser’s Forward goes forward');
{
  const r = await page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const w = () => new Promise(x => setTimeout(x, 400));
    setTab('chat'); await w(); setTab('crew'); await w(); setTab('handoff'); await w();
    history.back(); await w(); const a = S.tab;
    history.forward(); await w(); const b = S.tab;
    history.back(); await w(); history.back(); await w(); const c = S.tab;
    history.forward(); await w(); history.forward(); await w(); const d = S.tab;
    return [a, b, c, d];
  });
  ok(r.join() === 'crew,handoff,chat,handoff', 'Back, Forward, Back twice, Forward twice: Crew, Handoff, Chat, Handoff', r);
}

section('Email when done, with no server, says the server is missing');
{
  const why = await page.evaluate(async () => { const live = AMV_API.live; const base = AMV_API.base; AMV_API.base = ''; const r = await _doneMailSet(true); AMV_API.base = base; return r.why; });
  ok(/needs AMV’s server/.test(why), 'not "Sign in first" to somebody signed in', why);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
section('Sign-up with no server says the account is on this device only');
{
  const so = await bootApp({ viewport: { width: 1280, height: 860 }, user: null });
  await so.page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); window.__t = []; const o = window.toast; window.toast = function(m){ window.__t.push(String(m)); try { return o.apply(this, arguments); } catch (e) {} }; openAuth('signup'); });
  await so.page.waitForTimeout(500);
  await so.page.fill('#ovr input[type="text"]', 'Real Person'); await so.page.fill('#ovr input[type="email"]', 'real@example.com');
  const alt = await so.page.$('#ovr :text("Use a password instead")'); if (alt && await alt.isVisible()) { await alt.click(); await so.page.waitForTimeout(300); }
  await so.page.fill('#ovr input[type="password"]', 'a long enough passphrase here');
  await so.page.click('#ovr button:has-text("Create Free Account")'); await so.page.waitForTimeout(1500);
  const r = await so.page.evaluate(() => ({ signed: !!(S.user && S.user.email), said: window.__t }));
  ok(r.signed && r.said.some(m => /on this device only, because this AMV is not connected to its server/.test(m)), 'signed in on this device, and told so', r);
  ok(so.errors.length === 0, 'no page errors', so.errors.slice(0, 3));
  await so.close();
}

if (report('what-a-customer-found-stays-fixed') > 0) process.exitCode = 1;
done();

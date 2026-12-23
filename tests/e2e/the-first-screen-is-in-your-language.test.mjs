/* THE FIRST SCREEN IS IN YOUR LANGUAGE, NAMES AND NUMBERS INCLUDED.

   Found on Dec 22: a Spanish customer's Home said "Good evening, Dana" after
   every reload, and everything in Settings with a number in it stayed English
   after a language was chosen. The app drew its screen first, fetched the words
   second, and translated what was there in place - which works for a sentence
   the dictionary has word for word, and not for one with a name in it.

   So the page asks for the language with itself, the first screen is made in it,
   and a language that lands late has the screen made again - without taking the
   words out of anybody's hands. Measured with the real server's code, a real
   sign-up and real reloads. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const env = makeEnv({ APP_URL: 'http://localhost:0', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
const outbound = makeOutbound();
outbound.on(/.*/, () => ({ ok: true, data: [] }));
const live = await bootLive({ env, outbound }), { page, errors } = live;

await page.evaluate(async () => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', 'dana@example.com'); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); saveStr('amv_seen_tour', '1');
  document.getElementById('cookie-consent-banner')?.remove(); closeOvr(); setTab('chat');
});

/* How long each kind of file takes to arrive, and how often a language is asked for. */
let packWait = 0, appWait = 0; const asked = [];
await page.context().route(/\/i18n\/[a-z]+\.json$/, async r => { asked.push(new URL(r.request().url()).pathname); if (packWait) await new Promise(x => setTimeout(x, packWait)); await r.continue(); });
await page.context().route(/\/app\.[a-f0-9]{12}\.js$/, async r => { if (appWait) await new Promise(x => setTimeout(x, appWait)); await r.continue(); });
/* Every greeting that is ever on the screen, from the first one. */
await page.addInitScript(() => {
  window.__greetings = [];
  const look = () => { const w = document.createTreeWalker(document.querySelector('#vc') || document, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = (w.currentNode.nodeValue || '').replace(/[\u2066-\u2069]/g, '').trim(); if (/\bDana\b/.test(t) && !window.__greetings.includes(t)) window.__greetings.push(t); } };
  new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true });
});
const greetings = () => page.evaluate(() => window.__greetings.slice());
const EN = /Good (morning|afternoon|evening)|Good to see you|Welcome back|What/;
const home = async (n) => { await page.waitForFunction((n) => window.__greetings.length >= n, n, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400); };
/* Opened afresh in a language, with no copy of it kept from before - from an empty page,
   so the one being left cannot ask for anything on its way out. */
const SITE = await page.evaluate(() => location.origin + '/');
const reload = async (lang) => {
  await page.evaluate(async (l) => { localStorage.setItem('amv_lang', l); for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) if (/\/i18n\//.test(q.url)) await c.delete(q); } }, lang);
  await page.goto('about:blank'); asked.length = 0; await page.goto(SITE, { waitUntil: 'load' }); };

section('The words are there first: nothing is ever drawn in English');
{
  appWait = 700; packWait = 0;
  await reload('es'); await home(1);
  const g = await greetings();
  ok(g.length === 1 && !EN.test(g[0]), 'the only greeting ever on the screen is the Spanish one, with the name in it', g);
  ok(asked.filter(p => p === '/i18n/es.json').length === 1, 'and the language was asked for once', asked);
  appWait = 0;
}

section('The words land late: the screen is made again in them');
{
  packWait = 1500;
  await reload('es');
  await page.waitForFunction(() => window.__greetings.length >= 1, null, { timeout: 10000 });
  /* Somebody quick starts typing before their language is here. */
  await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); const t = document.getElementById('mta'); t.focus(); t.value = 'hola, una pregunta sobre'; t.dispatchEvent(new Event('input', { bubbles: true })); t.setSelectionRange(5, 8); });
  await home(2);
  const g = await greetings();
  ok(g.length === 2 && EN.test(g[0]) && !EN.test(g[1]), 'English first, because nothing else was here, then Spanish', g);
  const box = await page.evaluate(() => { const t = document.getElementById('mta'); return { v: t.value, a: t.selectionStart, b: t.selectionEnd, on: document.activeElement === t, ph: t.placeholder, n: document.querySelectorAll('#mta').length }; });
  ok(box.v === 'hola, una pregunta sobre' && box.n === 1, 'what was typed meanwhile is still in the box', box);
  ok(box.on && box.a === 5 && box.b === 8, 'with the caret where it was', box);
  ok(!/Ask anything/.test(box.ph), 'and the box itself speaks Spanish', box.ph);
  ok(asked.filter(p => p === '/i18n/es.json').length === 1, 'one request, not one from the page and one from the app', asked);
  packWait = 0;
}

section('Not while a reply is being written, and not over a box being typed in');
{
  const r = await page.evaluate(async () => {
    const out = {}, cm = document.getElementById('cm');
    cm.dataset.same = '1'; const k = _turnKey(S.cur); _TURNS.set(k, { conv: k });
    await _setLanguage('fr'); out.lang = _lang(); out.kept = (document.getElementById('cm') || {}).dataset.same === '1'; out.label = document.querySelector('.snb[data-tab="handoff"]')?.textContent.trim() || '';
    _TURNS.delete(k); _langRedraw(); out.after = (document.getElementById('cm') || {}).dataset.same === '1';
    const other = document.createElement('input'); other.id = 'typing-here'; other.value = 'half a word'; document.getElementById('vc').appendChild(other); other.focus();
    _langRedraw(); out.other = (document.getElementById('typing-here') || {}).value || '';
    return out;
  });
  ok(r.lang === 'fr' && r.kept, 'a reply on its way is left where it is', r);
  ok(r.label && !/^Handoff$/.test(r.label), 'while the words around it change at once', r.label);
  ok(r.after === false, 'and with no reply running the screen is made again', r);
  ok(r.other === 'half a word', 'a box somebody is typing in is not taken away', r);
}

section('Chosen in Settings: every sentence, at the press');
{
  await reload('en'); await home(1);
  ok(asked.length === 0, 'an English page asks for no language', asked);
  await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); window.__toasts = []; const t = window.toast; window.toast = (m, ...x) => { window.__toasts.push(String(m)); return t(m, ...x); }; S.settingsPane = 'language'; setTab('settings'); });
  await page.waitForSelector('.set-pane [data-lang="de"]');
  packWait = 600;
  await page.click('.set-pane [data-lang="de"]');
  const now = await page.evaluate(() => document.querySelector('.set-pane [data-lang="de"]').classList.contains('on'));
  ok(now, 'the press shows at once, while the words are on their way');
  await page.waitForFunction(() => _i18nPackHave('de') && window.__toasts.length, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const s = await page.evaluate(() => ({ t: window.__toasts, focus: (document.activeElement || {}).dataset?.lang || '', head: document.querySelector('.set-pane').textContent.slice(0, 160), lang: document.documentElement.lang }));
  ok(s.t.length === 1 && /Deutsch/.test(s.t[0]) && !/Language|German/.test(s.t[0]), 'it says so in German, and calls the language by its own name', s.t);
  ok(s.focus === 'de', 'somebody using the keyboard is still where they pressed', s.focus);
  ok(!/Appearance|language AMV/i.test(s.head), 'and Settings itself is German', s.head);
  packWait = 0;
  await page.click('#set-close'); await page.waitForTimeout(500);
  const g = await page.evaluate(() => { const h = [...document.querySelectorAll('#cv *')].map(x => x.childNodes.length === 1 && x.firstChild.nodeType === 3 ? x.textContent.trim() : '').find(t => /Dana/.test(t)); return h || ''; });
  ok(g && !EN.test(g), 'the page behind it greets them in German too', g);
}

section('Asked for in chat, it is the same change, and one that fails is not called done');
{
  const r = await page.evaluate(async () => {
    const out = {}; out.did = await AMVConnectors.run('settings.set_language', { code: 'pt' }); out.lang = _lang();
    const h = [...document.querySelectorAll('#cv *')].map(x => x.childNodes.length === 1 && x.firstChild.nodeType === 3 ? x.textContent.trim() : '').find(t => /Dana/.test(t)); out.h = h || '';
    return out;
  }).catch(e => ({ threw: String(e).slice(0, 200) }));
  ok(r.lang === 'pt' && /Dana/.test(r.h) && !EN.test(r.h), 'AMV changes the language and the screen follows, greeting and all', r);
  await page.context().route(/\/i18n\/ko\.json$/, x => x.fulfill({ status: 503, body: 'down' }));
  const bad = await page.evaluate(async () => { try { const d = await AMVConnectors.run('settings.set_language', { code: 'ko' }); return { d }; } catch (e) { return { said: e.message }; } });
  ok(bad.said && /could not be loaded/.test(bad.said) && !bad.d, 'a language that did not arrive is not reported as changed', bad);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await live.close();
report('the-first-screen-is-in-your-language');
done();

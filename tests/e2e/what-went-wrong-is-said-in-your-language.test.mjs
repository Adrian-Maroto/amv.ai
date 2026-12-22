/* WHAT WENT WRONG IS SAID IN YOUR LANGUAGE (Dec 22).

   signing-in-is-said-in-every-language reads the code; this looks at the screen.
   Three holes were found together, and each had the translation sitting in the
   dictionary unused:

     - the short notices ("Link copied") were drawn outside the part of the page
       that is translated, and the one function that draws them never looked a
       text up;
     - the pages a share link opens are drawn before the reader's language has
       arrived, and nothing came back to translate them;
     - a server's refusal at sign-in was shown as it came, in English - and after
       a Google sign-in it was not shown at all: "too many tries", a server in
       trouble and no connection fell through to the offline path, and the person
       looked signed in, with no session, on screens where nothing then worked. */
import { bootApp, serveApp, BROWSER, LAUNCH } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { lookupFor } from '../lib/sentences.mjs';

/* What the dictionary says, looked up with the page's own function. */
const ES = lookupFor('es');

const app = await bootApp({ tab: 'chat', user: null });
const { page, errors } = app;
const speak = (code) => page.evaluate(async (c) => { saveStr('amv_lang', c); await _i18nLoadPack(c); _translateUI(); return _i18nPackHave(c); }, code);

section('A notice is in the language on the screen, whoever sends it');
{
  await speak('es');
  const r = await page.evaluate(async () => {
    const box = document.getElementById('toast-wrap'); box.innerHTML = '';
    toast('Link copied', 'success');
    const said = box.querySelector('.toast span').textContent;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const heard = document.getElementById('sr-live').textContent;
    toast('Link copied', 'success');
    const once = box.querySelectorAll('.toast').length;
    toastAction('Link copied', 'Undo', () => {});
    const act = box.querySelector('.toast-act');
    toast('Chat with Marta about Tuesday', 'info');
    const own = [...box.querySelectorAll('.toast span')].pop().textContent;
    toast('Signed out and erased 12 items from this device.', 'success');
    const num = [...box.querySelectorAll('.toast span')].pop().textContent;
    box.innerHTML = '';
    return { said, heard, once, text: act.querySelector('span').textContent, btn: act.querySelector('.toast-btn').textContent, own, num };
  });
  ok(r.said === 'Enlace copiado', 'a caller that passes plain English still gets Spanish on screen', r.said);
  ok(r.heard === 'Enlace copiado', 'and read out by a screen reader', r.heard);
  ok(r.once === 1, 'the same notice twice is still one notice', r.once);
  ok(r.text === 'Enlace copiado' && r.btn === 'Deshacer', 'a notice with a button, the button too', r);
  ok(r.num === 'Se cerró la sesión y se borraron 12 elementos de este dispositivo.', 'with a number in it', r.num);
  ok(r.own === 'Chat with Marta about Tuesday', 'and words that are not AMV’s own are left as they are', r.own);
  /* The bar along the edge of the page - no connection, a network that blocks AMV -
     is drawn outside the translated part too. */
  const bar = await page.evaluate(async () => { const b = () => document.getElementById('offline-bar'), read = () => [b().querySelector('.offline-bar-msg').textContent, b().querySelector('button').getAttribute('aria-label')];
    window.dispatchEvent(new Event('offline')); const off = read(); window.dispatchEvent(new Event('online')); _netBlockedNotice(); const net = read(); b().querySelector('button').click(); return { off, net }; });
  ok(bar.off[0].endsWith(ES('You’re offline. Changes are saved on this device and will sync when you’re back online.')) && bar.off[1] === ES('Dismiss this message') && !/offline\. Changes/.test(bar.off[0]), 'the bar that says there is no connection, and its close button', bar.off);
  ok(/servidor/.test(bar.net[0]) && !/security policy/.test(bar.net[0]), 'and the one that says this network blocks AMV', bar.net);
  const en = await page.evaluate(() => { saveStr('amv_lang', 'en'); _translateUI(); const box = document.getElementById('toast-wrap'); box.innerHTML = ''; toast('Link copied'); const t = box.querySelector('.toast span').textContent; box.innerHTML = ''; return t; });
  ok(en === 'Link copied', 'in English it is English', en);
}

/* Answers for /auth/*, as a server would give them. `S.user` is what says
   somebody is signed in. */
const serve = (answer) => page.evaluate((a) => {
  window.__real = window.__real || window.fetch;
  AMV_API.base = 'https://amv-stub.workers.dev'; try { AMV_API.token = ''; } catch (e) {}
  window.__asked = [];
  window.fetch = async (u, o) => {
    if (!String(u).includes('amv-stub')) return window.__real(u, o);
    const p = String(u).replace(/^.*workers\.dev/, '');
    if (!p.startsWith('/auth/')) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__asked.push(p);
    if (a.cut) throw new TypeError('Failed to fetch');
    return new Response(a.raw != null ? a.raw : JSON.stringify(a.body || {}), { status: a.status || 200, headers: { 'Content-Type': 'application/json' } });
  };
}, answer);

section('A refusal at sign-in is said in the language of the form');
{
  await speak('es');
  const at = async (answer) => { await serve(answer); return page.evaluate(async () => {
    openAuth('login'); for (let i = 0; i < 60 && !document.getElementById('a-email'); i++) await new Promise(r => setTimeout(r, 50));
    document.getElementById('a-email').value = 'ana@example.com'; document.getElementById('a-pass').value = 'some long phrase here';
    document.getElementById('auth-submit').click();
    const e = () => document.getElementById('auth-err');
    for (let i = 0; i < 100 && !(e() && e().textContent && e().style.display !== 'none' && window.__asked.length); i++) await new Promise(r => setTimeout(r, 50));
    const t = e().textContent; closeOvr(); return { t, asked: window.__asked, user: S.user }; }); };
  const wait = await at({ status: 503, body: { error: 'AMV could not check that address just now. Please try again in a few minutes.' } });
  ok(wait.t === 'AMV no pudo comprobar esa dirección ahora mismo. Inténtalo de nuevo en unos minutos.' && wait.asked.includes('/auth/login'), 'the server’s own sentence', wait);
  const name = await at({ status: 409, body: { error: 'anna@acme.com is already in the team.', errorT: ['{0} is already in the team.', 'anna@acme.com'], code: 'x' } });
  ok(/anna@acme\.com/.test(name.t) && !/is already/.test(name.t), 'one with a name in it: the sentence in Spanish, the name as it is', name.t);
  const odd = await at({ status: 502, raw: '<html>Bad gateway</html>' });
  ok(odd.t.length > 5 && !/[<>]|gateway/i.test(odd.t) && odd.t !== 'That did not work. Try again.', 'and an answer that is no answer is a sentence too', odd.t);
}

section('After a Google sign-in, only AMV’s server signs anybody in');
{
  await speak('es');
  const jwt = await page.evaluate(() => { const b = o => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return [b({ alg: 'x' }), b({ email: 'ana@example.com', name: 'Ana' }), 'sig'].join('.'); });
  const with_ = async (answer, form) => { await serve(answer); return page.evaluate(async ([jwt, form]) => {
    document.getElementById('toast-wrap').innerHTML = ''; closeOvr(); S.user = null; localStorage.removeItem('amv_user');
    if (form) { openAuth('login'); for (let i = 0; i < 60 && !document.getElementById('auth-err'); i++) await new Promise(r => setTimeout(r, 50)); }
    await handleGoogleCred({ credential: jwt });
    const e = document.getElementById('auth-err'), t = document.querySelector('#toast-wrap .toast span');
    const out = { inForm: e ? e.textContent : null, notice: t ? t.textContent : null, user: S.user && S.user.email, kept: !!localStorage.getItem('amv_user'), asked: window.__asked };
    closeOvr(); return out; }, [jwt, !!form]); };
  const out = r => !r.user && !r.kept;
  const many = await with_({ status: 429, body: { error: 'Too many sign-in attempts from here. Give it a moment.', code: 'rate_limited' } }, true);
  ok(out(many) && many.inForm === ES('Too many sign-in attempts from here. Give it a moment.') && !/attempts/.test(many.inForm), 'too many tries: nobody is signed in, and the form says why in Spanish', many);
  const down = await with_({ status: 500, raw: 'oops' });
  ok(out(down) && down.notice === ES('Google sign-in did not finish. Try again, or use your email.') && !/did not finish/.test(down.notice), 'a server in trouble: the same, as a notice when no form is open', down);
  const cut = await with_({ cut: true });
  ok(out(cut) && cut.notice === ES('AMV could not reach its server just now. Check your connection and try again.'), 'no connection: the same', cut);
  const not = await with_({ status: 401, body: { error: 'Google has not confirmed that this address belongs to that account, so AMV cannot sign you in with it.', code: 'google_unverified' } }, true);
  ok(out(not) && /^Google no ha confirmado/.test(not.inForm), 'an address Google has not confirmed: that is what is said', not);
  const none = await with_({ status: 200, body: { email: 'ana@example.com', name: 'Ana' } });
  ok(out(none) && none.notice === ES('AMV could not finish signing you in just now. Nothing was signed in. Try again in a moment.') && !/could not finish/.test(none.notice), 'an answer that says yes and brings no session is not a sign-in either', none);
  const yes = await with_({ status: 200, body: { email: 'ana@example.com', name: 'Ana', token: 'tok', refreshToken: 'r' } });
  ok(yes.user === 'ana@example.com', 'and with a session they are in', yes);
  await page.evaluate(() => { window.fetch = window.__real; AMV_API.base = ''; try { AMV_API.token = ''; } catch (e) {} S.user = null; localStorage.removeItem('amv_user'); closeOvr(); });
}

section('Deleting an account is said whole, in the language of the page');
{
  const texts = () => page.evaluate(() => {
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    _confirmDeleteAccount(); _translateUI();
    const box = document.getElementById('del-bg'), w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), out = [];
    while (w.nextNode()) { const t = w.currentNode.nodeValue.trim(); if (/[A-Za-z]{3}/.test(t)) out.push(t); }
    const label = document.querySelector('label[for="del-confirm"]').textContent; closeOvr(); return { out, label };
  });
  await speak('en'); const en = await texts();
  await speak('de'); const de = await texts();
  const same = de.out.filter(t => en.out.includes(t));
  ok(en.out.length >= 6 && de.out.length === en.out.length && same.length === 0, 'not one line of it stays in English', { same, n: [en.out.length, de.out.length] });
  ok(/DELETE/.test(de.label) && /Best/.test(de.label), 'and the word to type is the word that is asked for', de.label);
  await page.evaluate(() => { delete AMV_API.live; delete AMV_API.hasSession; saveStr('amv_lang', 'en'); _translateUI(); });
}
await app.close();

section('A shared chat greets its reader in their own language, and leaves the chat alone');
{
  const site = await serveApp({ apiBase: '' });
  const browser = await BROWSER.launch(LAUNCH);
  const b64 = o => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');
  /* "Save" and "Cancel" are words AMV has translations for: said by a person,
     they are not AMV's to translate. */
  const chat = '#share=' + b64({ t: 'Settings', m: [{ r: 'u', c: 'Save' }, { r: 'a', c: 'Cancel' }] });
  const art = '#art=' + b64({ k: 'art', t: 'Settings', h: false, l: 'js', c: 'Save' });
  /* A first visit, from the link, with nothing stored: the language is the browser's. */
  const visit = async (locale, hash) => {
    const ctx = await browser.newContext({ locale, viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(site.url + hash, { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('.shared-view') && (['en', 'auto'].includes(_lang()) || _i18nPackHave(_lang())), null, { timeout: 20000 });
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ dir: document.documentElement.dir, title: (document.querySelector('.shared-view h1') || {}).textContent, try_: (document.querySelector('.shared-head .btn, .shared-view .btn') || {}).textContent, foot: (document.querySelector('.shared-foot') || {}).textContent,
      who: [...document.querySelectorAll('.shared-role')].map(e => e.textContent), said: [...document.querySelectorAll('.shared-body')].map(e => e.textContent.trim()), code: (document.querySelector('.shared-art-code') || {}).textContent, all: document.querySelector('.shared-view').textContent,
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    await ctx.close(); return r;
  };
  const es = await visit('es-ES', chat);
  ok(es.try_ === 'Probar AMV gratis' && /Hecho con AMV\./.test(es.foot) && es.who[0] === 'Tú', 'in Spanish for a reader in Spain, on their first visit', es);
  ok(es.title === 'Settings' && es.said.join() === 'Save,Cancel', 'the title and what was said stay as they were written', es);
  const ar = await visit('ar-EG', chat);
  ok(ar.dir === 'rtl' && ar.try_ === 'جرّب AMV مجانًا' && ar.wide <= 0, 'in Arabic, read from the right, with nothing off the side', ar);
  const en = await visit('en-US', chat);
  ok(en.try_ === 'Try AMV free' && en.who.join() === 'You,AMV', 'in English for an English reader', en);
  const a = await visit('fr-FR', art);
  ok(a.try_ === 'Essayer AMV gratuitement' && a.title === 'Settings' && a.code === 'Save', 'a shared piece of work the same way, its code untouched', a);
  const cut = await visit('ja-JP', '#share=xx%%');
  ok(!/This shared link is incomplete/.test(cut.all) && /[\u3040-\u30ff]/.test(cut.all), 'and a link cut short says so in Japanese', cut.all);
  await browser.close(); site.server.close();
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
if (report('what-went-wrong-is-said-in-your-language') > 0) process.exitCode = 1;
done();

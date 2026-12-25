/* WHAT GOES WRONG IS SAID IN THE READER'S LANGUAGE (Dec 25).

   Walking every screen finds the words on the screens. It does not find the words that need
   something to happen first: a payment that did not go through, a message too long for one
   request, a password written into a job, a box on somebody else's website, the window Google's
   files are chosen in. All of those were English for everybody. So each is made to happen here. */
import { bootApp, BROWSER, LAUNCH } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { page, browser, close, errors } = await bootApp({ blockServiceWorkers: true });
const speak = async (c, word) => { await page.evaluate(c => _setLanguage(c), c); await page.waitForFunction(w => T('Loading') === w, word, { timeout: 15000 }); };
const EN = /\b(the|your|and|was|this|could not|please)\b/i;

section('A payment that did not go through');
{
  const at = Date.UTC(2027, 0, 5, 12), notice = (state, message) => page.evaluate(([state, message, at]) => {
    document.getElementById('bill-notice')?.remove(); try { sessionStorage.clear(); } catch (e) {}
    _showBillingNotice({ state, graceEndsAt: at, since: 1, message });
    const n = document.getElementById('bill-notice');
    return n && { text: n.innerText, x: n.querySelector('#bill-x').getAttribute('aria-label'), fix: n.querySelector('#bill-fix').textContent };
  }, [state, message, at]);
  const words = 'Your last payment did not go through. Update your card to keep your plan - it stays active until Tue, 05 Jan 2027 12:00:00 UTC.';
  const en = await notice('past_due', words);
  ok(en && en.text.includes(words), 'in English it is the server\'s own sentence', en);
  await speak('de', 'Wird geladen');
  const de = await notice('past_due', words);
  ok(de && /Ihre letzte Zahlung/.test(de.text) && /5\. Januar 2027/.test(de.text) && !EN.test(de.text), 'in German it is German, with the day written the German way', de);
  ok(de && de.fix === 'Karte aktualisieren' && !EN.test(de.x), 'and so are its button and its way out', de);
  for (const s of ['paused', 'lapsed', 'unconfirmed', 'unconfirmed_lapsed']) {
    const r = await notice(s, 'The words of the server, and your plan.');
    ok(r && !EN.test(r.text) && r.text.length > 60, 'the same for a payment that is "' + s + '"', r && r.text.slice(0, 120));
  }
  const other = await notice('something_new', 'The words of the server.');
  ok(other && /The words of the server/.test(other.text), 'a state this page does not know keeps the server\'s words, never a wrong sentence', other);
  await page.evaluate(() => document.getElementById('bill-notice')?.remove());
}

section('An answer that did not come');
{
  const r = await page.evaluate(() => [401, 413, 429, 503, 0].map(s => T(aegisErrorMessage(s, ''))));
  ok(r.every(x => x && !EN.test(x)), 'whatever the reason, it is said in German', r);
  const odd = await page.evaluate(() => aegisErrorMessage(400, 'messages.3: wrong shape'));
  ok(/400: messages\.3/.test(odd) && /Engine/.test(odd), 'and what the engine said about a refused request is kept, for whoever has to look', odd);
}

section('A password written where a job keeps its words');
{
  await speak('es', 'Cargando');
  const r = await page.evaluate(async () => { const said = refuseSecrets('Log in to my Gmail, password: Hunter2!x', 'crew'); await new Promise(r => setTimeout(r, 300)); const o = document.getElementById('ovr'); const t = o.innerText; closeOvr(); return { said, t }; });
  ok(r.said === false && /contraseña/.test(r.t) && /Conectar Gmail/.test(r.t), 'it is refused, named, and the way out is there', r.t);
  ok(!EN.test(r.t) && !/Hunter2/.test(r.t), 'all of it in Spanish, and never the password itself', r.t);
}

section('The words AMV writes for somebody');
{
  const chips = await page.evaluate(async () => { setTab('chat'); newChat(); await new Promise(r => setTimeout(r, 400)); return [...document.querySelectorAll('.chome-chip')].map(b => b.dataset.q); });
  ok(chips.length === 5 && chips.every(q => q && !EN.test(q)), 'the five ways to start put Spanish into the box', chips);
  const lib = await page.evaluate(() => getDefaultPrompts().map(p => _promptText(p)));
  ok(lib.length >= 10 && lib.every(t => !EN.test(t)), 'and so do the ready prompts', lib.map(t => t.slice(0, 50)));
  const own = await page.evaluate(() => _promptText({ id: 'u1', text: 'Try again' }));
  ok(own === 'Try again', 'while a prompt somebody wrote is never touched', own);
}

section('The chat on somebody else\'s website');
{
  let paint = null;
  const visit = async (locale) => {
    const ctx = await browser.newContext({ locale, viewport: { width: 380, height: 560 }, serviceWorkers: 'block' }), p = await ctx.newPage();
    const url = page.url().split('#')[0].split('?')[0];
    /* On a slow line the words arrive after the widget's own code does. */
    await p.route('**/i18n/*.json', async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
    await p.goto(url + '#embed=1&k=pk_test', { waitUntil: 'load' });
    await p.waitForSelector('#emb-ta', { timeout: 15000 });
    await p.waitForSelector('.emb-bubble', { timeout: 15000 });
    const r = await p.evaluate(() => ({ ph: document.getElementById('emb-ta').placeholder, box: document.getElementById('emb-ta').getAttribute('aria-label'), send: document.getElementById('emb-send').getAttribute('aria-label'),
      x: document.getElementById('emb-x').getAttribute('aria-label'), title: document.getElementById('emb-title').textContent, hi: document.querySelector('.emb-bubble').textContent.trim() }));
    if (!paint) paint = await p.evaluate(() => { const c = getComputedStyle(document.getElementById('emb-ta')); return [c.backgroundColor, c.color]; });
    await ctx.close(); return r;
  };
  const en = await visit('en-US'), de = await visit('de-DE');
  ok(en.ph === 'Type your message…' && en.hi === 'Hi! How can I help you today?', 'an English visitor meets it in English', en);
  ok(de.ph === 'Schreiben Sie Ihre Nachricht…' && Object.keys(de).every(k => de[k] && de[k] !== en[k]), 'a German one in German: the box, both buttons, the title and the greeting', de);
  ok(paint[0] === 'rgb(255, 255, 255)' && paint[1] === 'rgb(26, 26, 46)', 'and its box is white with dark letters, like the window it is in', paint);
}

section('A price in a line that runs from the right');
{
  const price = () => page.evaluate(() => { const e = document.createElement('p'); e.dir = document.documentElement.dir; e.style.cssText = 'position:fixed;top:0;left:0;font:20px sans-serif'; e.textContent = _usd(20) + '/' + T('month'); document.body.append(e);
    const n = e.firstChild, at = c => { const i = n.data.indexOf(c), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return r.getBoundingClientRect().left; }; const out = [at('U'), at('S'), at('$'), n.data]; e.remove(); return out; });
  await speak('ar', 'جارٍ التحميل');
  const [u, s, d, text] = await price();
  ok(u < s && s < d, 'the sign stays behind its letters: US$, never $US', [u, s, d, text]);
}

section('The window a Google file is chosen in');
{
  await speak('ar', 'جارٍ التحميل');
  const cfg = await page.evaluate(() => ({ clientId: 'x', apiKey: 'y', appId: '1234567', lang: _lang(), words: _PICK_SAYS.map(w => T(w)) }));
  ok(cfg.words.length === 9 && cfg.words.every(w => /[\u0600-\u06ff]/.test(w)), 'its words travel with its settings', cfg.words);
  const open = async (c) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' }), p = await ctx.newPage();
    await p.route(u => /google\.com$/.test(u.hostname), r => r.abort());
    await p.goto(new URL('/picker.html', page.url()).href + '#' + Buffer.from(encodeURIComponent(JSON.stringify(c))).toString('base64'), { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('button', { timeout: 15000 });
    const r = await p.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, title: document.title, say: document.getElementById('say').textContent, buttons: [...document.querySelectorAll('button')].map(b => b.textContent) }));
    await ctx.close(); return r;
  };
  const ar = await open(cfg), bare = await open({ clientId: 'x', apiKey: 'y', appId: '1234567' });
  ok(ar.dir === 'rtl' && ar.lang === 'ar' && ar.say === cfg.words[4] && ar.title === cfg.words[5] && ar.buttons.join() === cfg.words[6] + ',' + cfg.words[7], 'when Google does not load it says so in Arabic, from the right, with both ways on', ar);
  ok(/could not load/.test(bare.say) && bare.buttons.join() === 'Try again,Close', 'and in English when no words came with it', bare);
  const evil = await open({ ...cfg, words: cfg.words.map(() => '<img src=x onerror=alert(1)>') });
  ok(evil.say === '<img src=x onerror=alert(1)>', 'the words are only ever words, whoever wrote the address', evil);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await close();
report(); done();

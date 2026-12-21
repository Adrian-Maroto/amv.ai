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
  ok(/prompt was closed/.test(r.pkFail[0]) && !r.pkFail[1] && /couldn’t open/.test(r.gFail[0]) && !r.gFail[1] && r.gFail[2], 'what went wrong is said in the form, with the button whole and ready again', r);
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

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold-3') > 0) process.exitCode = 1;
done();

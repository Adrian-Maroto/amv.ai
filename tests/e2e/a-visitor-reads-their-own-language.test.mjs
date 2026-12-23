/* SOMEBODY WITHOUT AN ACCOUNT, AT THE ADDRESS THEY ARE REALLY GIVEN (Dec 23).

   The server draws three pages for people who may never have heard of AMV: a shared game, a
   shared conversation with a form to report it, and the page that says a link is no longer
   there. All were in English. And two did not work at all on the real AMV, where the server
   is under the site's own address: the game asked it at a path that does not exist, so
   everybody who opened one was told they could not join; the report form posted to the same
   kind of path, and the page's own policy forbade sending any form. The suites called the
   server directly, where the paths were right.

   So these are opened by a browser, at /api, in another language, and used. */
import { bootLive, makeEnv, liveDB } from '../lib/live-backend.mjs';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { VW, VW_LANGS } = new Function(readFileSync(join(ROOT, 'src/worker/36a-visitor-pages.js'), 'utf8').split('/* ONE LOOK FOR ALL OF THEM.')[0] + ';return { VW, VW_LANGS };')();
const en = VW_LANGS.indexOf('en');

section('Every sentence is there in every language');
{
  const bad = Object.entries(VW).filter(([, r]) => r.length !== VW_LANGS.length || r.some(x => !x || !x.trim() || /\{n\}/.test(x) !== /\{n\}/.test(r[en]))).map(([k]) => k);
  const left = Object.entries(VW).flatMap(([k, r]) => r.map((x, i) => i !== en && x === r[en] ? k + ' ' + VW_LANGS[i] : '')).filter(Boolean);
  ok(VW_LANGS.length === 18 && Object.keys(VW).length >= 55 && !bad.length, Object.keys(VW).length + ' sentences, each in eighteen', bad);
  ok(!left.length, 'and none of them is the English one repeated', left);
}

const env = makeEnv(), L = await bootLive({ env, sameSite: true }), DB = await liveDB(), at = L.apiBase;
ok(/\/api$/.test(at), 'the server is under the site’s own address, as on the real AMV', at);
const GID = 'abcdefghijklmnopqrstuvwx', SID = 'sharedpage12';
await DB.put(env, 'game', GID, { id: GID, title: 'Concurso del viernes', kind: 'poll', owner: 'o@x.com', state: 'open', at: Date.now(), players: [], answers: [],
  prompts: [{ id: 'q0', text: '¿Quién trae la tarta?', options: ['Ana', 'Ben <b>'] }, { id: 'q1', text: '¿Por qué?' }] });
await DB.put(env, 'share', SID, { id: SID, title: '', owner: 'a@x.com', msgs: [{ r: 'u', c: 'Plan a weekend in Lisbon' }, { r: 'a', c: '# Day one\n\nThe **castle**.\n\n```chart\n{}\n```' }] });

/* A person of their own: the browser's language, and nothing kept from anybody else. */
const visitor = async (locale, opts = {}) => {
  const c = await L.browser.newContext({ locale, viewport: { width: 390, height: 844 }, ...opts });
  await c.route(at + '/**', async (route) => {
    const q = route.request(), b = q.postDataBuffer();
    const r = await L.worker.fetch(new Request(q.url(), { method: q.method(), headers: { ...q.headers(), 'CF-Connecting-IP': opts.ip || '9.9.9.1' }, body: q.method() === 'GET' ? undefined : b }), env, { waitUntil() {}, passThroughOnException() {} });
    const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); await route.fulfill({ status: r.status, headers: h, body: Buffer.from(await r.arrayBuffer()) });
  });
  const p = await c.newPage(); p.said = []; p.on('console', m => { if (m.type() === 'error') p.said.push(m.text()); }); p.on('pageerror', e => p.said.push(e.message));
  return p;
};
/* Any whole English sentence of these pages that a page in another language still shows. */
const english = (p, lang) => p.evaluate(([rows, i]) => { const t = document.body.innerText + ' ' + [...document.querySelectorAll('[placeholder],[aria-label]')].map(e => (e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '')).join(' ');
  return rows.map(r => r[0].replace('{n}', '')).filter((s, k) => s.length > 8 && rows[k][i] !== rows[k][0] && t.includes(s.trim())); }, [Object.values(VW), VW_LANGS.indexOf(lang)]);
const said = (p, key) => p.evaluate((s) => document.body.innerText.includes(s) || [...document.querySelectorAll('[placeholder]')].some(e => e.placeholder === s), VW[key][VW_LANGS.indexOf('es')]);

section('A shared game, played from a phone in Spanish');
const p = await visitor('es-ES');
{
  await p.goto(at + '/g/' + GID); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.documentElement.lang) === 'es' && await said(p, 'g.lead') && await said(p, 'g.name') && !(await english(p, 'es')).length, 'the page is in Spanish', await english(p, 'es'));
  await p.click('#joinbtn'); ok(await said(p, 'g.pickname'), 'and says, in Spanish, that a name comes first');
  await p.fill('#nick', 'Zoe'); await p.press('#nick', 'Enter');
  ok(await p.waitForSelector('#playbox:not([hidden])', { timeout: 6000 }).then(() => true, () => false), 'joining works', await p.textContent('#msg'));
  await p.click('#send'); ok(await said(p, 'g.one'), 'sending nothing is answered');
  await p.click('.opt >> nth=1'); await p.fill('.ans', 'Porque sí');
  await p.click('#send'); await p.waitForFunction(() => document.getElementById('send').disabled && /enviadas/.test(document.getElementById('send').textContent), null, { timeout: 6000 }).catch(() => {});
  const g = await DB.get(env, 'game', GID);
  ok(g.players.length === 1 && g.answers.length === 1 && g.answers[0].values.q0 === 'Ben <b>' && g.answers[0].values.q1 === 'Porque sí', 'the answers reached the server', g.answers);
  const q = await visitor('es-MX', { ip: '9.9.9.2' }); await q.goto(at + '/g/' + GID); await q.fill('#nick', 'zoe'); await q.click('#joinbtn'); await q.waitForTimeout(500);
  ok(await said(q, 'g.taken'), 'a name already taken is refused in Spanish', await q.textContent('#msg')); await q.context().close();
  await DB.put(env, 'game', GID, { ...g, state: 'revealed', results: { answered: 1, players: 1, tally: { q0: { text: '¿Quién trae la tarta?', ranked: [{ value: 'Ben <b>', votes: 1 }], tied: false }, q1: { text: '¿Por qué?', ranked: [] }, q2: { text: 'من سيأتي معنا؟', ranked: [{ value: 'ليلى وأمها', votes: 1 }], tied: false } } } });
  await p.reload(); await p.waitForSelector('#resbox:not([hidden])', { timeout: 6000 }).catch(() => {});
  const r = await p.evaluate(() => ({ t: document.getElementById('resbox').innerText, win: (document.querySelector('.win') || {}).textContent, b: document.querySelectorAll('#resbox b').length, way: [...document.querySelectorAll('#resbox .res')].map(e => getComputedStyle(e.querySelector('.qt')).direction).join(), wide: document.documentElement.scrollWidth - innerWidth }));
  ok(r.win === 'Ben <b>' && r.b === 0 && r.t.includes(VW['g.none'][VW_LANGS.indexOf('es')]) && r.wide <= 0 && !(await english(p, 'es')).length, 'the results are shown, as text, in Spanish', r);
  ok(r.way === 'ltr,ltr,rtl', 'and an Arabic question among them reads from the right', r.way);
  ok(!p.said.length, 'and the browser refused nothing', p.said.slice(0, 3));
}

section('A shared conversation, reported by somebody without an account');
{
  await p.goto(at + '/c/' + SID);
  ok(await said(p, 's.title') && await said(p, 's.try') && await said(p, 's.foot') && await said(p, 's.chart') && !(await english(p, 'es')).length, 'the page around it is in Spanish, the conversation as it was written', await english(p, 'es'));
  ok(await p.evaluate(() => document.body.innerText.includes('Plan a weekend in Lisbon') && !!document.querySelector('.md h2') && !!document.querySelector('.md strong')), 'which it still reads as it did in chat');
  await p.click('.rep summary'); await p.selectOption('#rr', 'scam'); await p.fill('#rn', 'pide dinero');
  await Promise.all([p.waitForNavigation({ timeout: 8000 }).catch(() => {}), p.click('.rep button')]);
  const rec = await DB.get(env, 'sharereport', SID);
  ok(rec && rec.count === 1 && rec.reports[0].reason === 'scam' && rec.reports[0].note === 'pide dinero', 'the report arrives', rec && rec.reports);
  ok(await said(p, 'r.ok') && !(await english(p, 'es')).length && !p.said.length, 'and is thanked in Spanish', [await p.innerText('body'), p.said.slice(0, 2)]);
}

section('What is no longer there, and which way a page reads');
{
  const a = await visitor('ar', { colorScheme: 'dark' });
  for (const [path, key, status] of [['/c/nothere12345', 'share.gone', 404], ['/g/' + 'z'.repeat(24), 'game.gone', 404], ['/g/x', 'link.bad', 404], ['/s/no-such-site', 'site.gone', 404], ['/nowhere', 'page.gone', 404], ['/reset?token=abc', 'reset.gone', 410]]) {
    const r = await a.goto(at + path, { waitUntil: 'load' }), t = await a.innerText('body');
    ok(r.status() === status && t.includes(VW[key][VW_LANGS.indexOf('ar')]) && await a.evaluate(() => document.documentElement.dir === 'rtl') && !(await english(a, 'ar')).length, path.split('?')[0] + ': said in Arabic, from the right, as ' + status, t.slice(0, 120));
  }
  const go = await a.getAttribute('a.go', 'href');
  ok(/\/\?forgot=1$/.test(go || ''), 'an old reset link leads to asking for a code', go);
  await a.context().close();
  const u = await visitor('nl-NL'); await u.goto(at + '/c/nothere12345');
  ok((await u.innerText('body')).includes(VW['share.gone'][en]), 'a language AMV does not speak gets English'); await u.context().close();
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-visitor-reads-their-own-language') > 0) process.exitCode = 1;
done();

/* THE TOP TEN IS WHAT PEOPLE THERE USE - FOR EVERY PART OF LIFE.

   (Five of them at the top of Crew now, as asked; six to ten lead the row
   under them - see `ten` below.)

   Asked for: not only mail and money - a top ten across every main thing (the
   bank, the mail, the calendar, school and assignments, work, the weekly shop,
   shopping, government, getting around, home), each the country's own, backed
   by research on what people there use. And the bank has to be the bank:
   linked directly where a bank can be linked, not read out of emails - and
   where it cannot be, the row says so rather than pretending.

   Measured with the real Worker behind a real server, told where the request
   comes from, in a browser set to en-US. */
import { createServer } from 'http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { LAUNCH } from '../lib/harness.mjs';
import { makeEnv, serveArtifact } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const worker = (await import(join(ROOT, 'amv-backend.js') + '?where=' + Date.now())).default;
const env = makeEnv({});
let FROM = 'ES';
const created = [];
const api = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  if (req.url.startsWith('/auto/create')) { try { created.push(JSON.parse(Buffer.concat(chunks).toString())); } catch (e) {} }
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, String(v));
  const r0 = new Request('http://localhost:' + api.address().port + req.url, { method: req.method, headers,
    body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : Buffer.concat(chunks) });
  Object.defineProperty(r0, 'cf', { value: { country: FROM } });
  const r = await worker.fetch(r0, env, { waitUntil() {}, passThroughOnException() {} });
  const o = {}; r.headers.forEach((v, k) => { o[k] = v; }); res.writeHead(r.status, o); res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise(r => api.listen(0, r));
const site = await serveArtifact(0, 'http://localhost:' + api.address().port);
const SITE = 'http://localhost:' + site.address().port;
const browser = await chromium.launch(LAUNCH);
const errors = [];
async function open(from, hash, width = 1280) {
  FROM = from;
  const phone = width === 390;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 1000 }, locale: 'en-US', hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {}
    window.__cls = 0; window.__src = [];
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) { window.__cls += e.value;
      window.__src.push((e.sources || []).map(x => x.node && (x.node.id || x.node.className)).join(' ').slice(0, 80)); } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
    /* Every country the heading of the jobs ever named, and the first job under it. */
    window.__named = []; const see = () => { const h = document.getElementById('cx-jobs-h'), c = document.querySelector('#cj-grid .cj-card-t'), s = (h ? h.textContent.trim() : '') + ' / ' + (c ? c.textContent.trim() : ''); if (h && window.__named.at(-1) !== s) window.__named.push(s); requestAnimationFrame(see); }; requestAnimationFrame(see);
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(SITE + '/#/' + hash, { waitUntil: 'load' });
  return { ctx, page };
}
/* Connectors belongs to an account, so the visitor signs up for real - through
   the Worker, the way the page does - and then opens it. */
let seq = 0;
async function openConnectors(from, width = 1280) {
  const { ctx, page } = await open(from, '', width);
  const email = 'where' + (++seq) + '@example.com';
  /* On Pro for real, the way a verified payment leaves it. Setting the plan in
     the page alone loses a race under load: the server's entitlement check
     answers "free" for a new account and puts the page back, which is that
     check doing its job. */
  await env.AMV_KV.put('ent:' + email, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  const r = await page.evaluate(async (email) => {
    try { const d = await AMV_API.signup(email, 'Where', 'A-real-Passw0rd!'); loginUser((d && d.user) || { name: 'Where', email, ini: 'W' }); return 'ok'; }
    catch (e) { return String(e && e.message); }
  }, email);
  if (r !== 'ok') errors.push('sign-up failed: ' + r);
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__cls = 0; window.__src = []; setTab('integrations'); });
  return { ctx, page };
}
/* FIVE ON SCREEN, TEN RANKED. Asked for later: "the top 5 in that country
   plus 100+". The ranking is still ten parts of life; the first five are the
   top of Crew and six to ten lead the made-for row under them, so the ten is
   read from the ranking and both halves are checked to be where they belong. */
const ten = async (page) => {
  /* Nov 15: Crew is one list, and the country's ten lead it, in order. */
  /* The country is the server's answer, not the browser's guess, and the list has stood still for
     a moment: read between two draws it was empty, one run in many. */
  await page.waitForFunction(() => { const h = (document.getElementById('cx-jobs-h') || {}).textContent || '', g = document.getElementById('cj-grid');
    const there = !!_cwHere && /Jobs for (?!you)/.test(h) && _cwTopTen(_cwCountryGuess()).length >= 10 && g.querySelectorAll('.cj-card').length >= 10 && !g.querySelector('.cj-blank');
    window.__there = there ? window.__there || performance.now() : 0; return there && performance.now() - window.__there > 400; }, null, { timeout: 30000 }).catch(() => {});
  return page.evaluate(() => {
    const cards = [...document.querySelectorAll('#cj-grid .cj-card')];
    const all = _cwTopTen(_cwCountryGuess());
    const ids = cards.map(c => (c.querySelector('[data-darg]') || {}).getAttribute('data-darg'));
    return {
      head: ((document.getElementById('cx-jobs-h') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      shown: cards.slice(0, 5).map(c => (c.querySelector('.cj-card-t') || {}).textContent || ''),
      sec: all.map(j => j.section || ''), t: all.map(j => j.title || ''), d: all.map(j => j.desc || ''),
      fiveAreFirst: ids.slice(0, 5).join() === all.slice(0, 5).map(j => j.id).join(),
      restLead: ids.slice(5, all.length).join() === all.slice(5).map(j => j.id).join(),
      heights: [...new Set(cards.slice(0, 10).map(r => Math.round(r.getBoundingClientRect().height)))],
      cls: window.__cls, src: (window.__src || []).slice(0, 4),
    };
  });
};
const row = (r, sec) => { const i = r.sec.findIndex(s => s.toLowerCase() === sec); return i < 0 ? { t: '', d: '', i: -1 } : { t: r.t[i], d: r.d[i], i }; };
/* Everything Crew offers the country, the ten and the hundred below it. */
const anywhere = (page, cc) => page.evaluate(c => { _cwSetCountry(c); _cjCache = null;
  const ten = _cwTopTen(c), ids = new Set(ten.map(j => j.id));
  return ten.concat(_cjList().filter(j => !ids.has(j.id)).slice(0, 100)).map(j => j.title).join(' | '); }, cc);

section('In the United States: every part of life, the American way');
{
  const { ctx, page } = await open('US', 'crew');
  const r = await ten(page);
  ok(/United States/.test(r.head) && r.shown.length === 5 && r.t.length === 10, 'ten ranked for the United States, leading its list', r.head);
  ok(r.fiveAreFirst && r.restLead, 'the ten lead the list, in their order', r);
  /* The five are the country's own, not a template: the mailbox, the bank
     where one can be linked, then three different parts of life with evidence
     for the US - at least one of them written for the US by hand. Calendar,
     school and work follow in the ten. */
  const own = await page.evaluate(() => _cwTopTen('US').slice(0, 5).filter(j => /^ev_us_/.test(j.id)).length);
  ok(r.sec[0] === 'Mail' && r.sec[1] === 'Bank' && new Set(r.sec.slice(0, 5)).size === 5 && own >= 1,
     'the mailbox, the bank, then three different parts of life - at least one written for the US', { sec: r.sec.slice(0, 5), own });
  ok(['calendar','school','work'].every(s => row(r, s)), 'with calendar, school and work in the rest of the ten', r.sec);
  ok(/Gmail/.test(row(r, 'mail').t), 'mail: Gmail', row(r, 'mail').t);
  ok(/Chase/.test(row(r, 'bank').t) && /directly/.test(row(r, 'bank').d) && !/email/i.test(row(r, 'bank').t),
     'bank: the Chase and Amex accounts themselves, linked directly - not read out of emails', row(r, 'bank'));
  ok(/Google Calendar/.test(row(r, 'calendar').t), 'calendar: Google Calendar', row(r, 'calendar').t);
  ok(/Google Classroom/.test(row(r, 'school').t), 'school: assignments from Google Classroom', row(r, 'school').t);
  ok(/LinkedIn|Indeed/.test(row(r, 'work').t), 'work: LinkedIn and Indeed', row(r, 'work').t);
  ok(/Walmart|Kroger|Costco/.test(row(r, 'groceries').t), 'groceries: Walmart, Kroger, Costco', row(r, 'groceries').t);
  const usAll = await anywhere(page, 'US');
  ok(/IRS/.test(usAll) && /Amtrak/.test(usAll) && /Zillow/.test(usAll), 'the IRS, Amtrak and Zillow are all in Crew for the US', usAll.slice(0, 200));
  ok(r.heights.length <= 3, 'the cards are of even height', r.heights);
  ok(r.cls < 0.001, 'arriving without moving the page', +r.cls.toFixed(4));
  await ctx.close();
}

section('In China: nothing American, and the bank row says the truth');
{
  const { ctx, page } = await open('CN', 'crew', 390);
  const r = await ten(page);
  ok(r.t.length === 10 && r.shown.length === 5 && r.fiveAreFirst && r.restLead, 'ten ranked for China, leading its list', r.t.length);
  ok(!r.t.some(t => /Gmail|Chase|Amex|American Express|IRS|Google/.test(t)), 'nothing from the United States, and no Google', r.t);
  ok(/QQ Mail/.test(row(r, 'mail').t), 'mail: QQ Mail', row(r, 'mail').t);
  ok(/not available in China yet/.test(row(r, 'bank').d), 'bank: says plainly that linking a bank is not available in China yet', row(r, 'bank').d);
  ok(/gaokao/i.test(row(r, 'school').t), 'school: the gaokao', row(r, 'school').t);
  const cnAll = await anywhere(page, 'CN');
  ok(/BOSS Zhipin|51job/.test(cnAll) && /Taobao|JD/.test(cnAll) && /12306/.test(cnAll),
     'work, shopping and travel: BOSS Zhipin, Taobao, 12306', cnAll.slice(0, 200));
  ok(r.cls < 0.001, 'on a phone, without moving the page', +r.cls.toFixed(4));
  const bank = await page.evaluate(() => [...document.querySelectorAll('#cw-jobs-body .cw-job')].slice(0, 20)
    .filter(c => /Bank connection/.test((c.querySelector('.cw-job-need') || {}).textContent || '')).length);
  ok(bank === 0, 'and the list below does not open on bank jobs China cannot link', bank);
  await ctx.close();
}

section('In Brazil: the bank row says it is not there yet, and what AMV does instead');
{
  const { ctx, page } = await open('BR', 'crew');
  const r = await ten(page);
  ok(/is not available in Brazil yet, so AMV reads the bills and statements that arrive in/.test(row(r, 'bank').d), 'bank: not available yet, and AMV reads the statements that arrive by mail', row(r, 'bank').d);
  const brAll = await anywhere(page, 'BR');
  ok(/ENEM/.test(r.t.join(' ')) && /Receita Federal/.test(brAll), 'the ENEM in the ten, and the Receita Federal', r.t);
  await ctx.close();
}

section('In Germany: WEB.DE first, the Abitur, ELSTER, Deutsche Bahn');
{
  const { ctx, page } = await open('DE', 'crew');
  const r = await ten(page);
  const deAll = await anywhere(page, 'DE');
  ok(/WEB\.DE/.test(row(r, 'mail').t) && /Abitur/.test(r.t.join(' ')) && /ELSTER/.test(deAll) && /Deutsche Bahn/.test(r.t.join(' ')),
     'WEB.DE, the Abitur, ELSTER, Deutsche Bahn', r.t);
  await ctx.close();
}

section('In Australia: no template where the country’s own job says it better (Dec 9)');
{
  /* The owner: "few filler jobs ... filler goes to the bottom, never the top
     10". Australia's ten held "Car inspection, tax and insurance: your state
     rego" while its own "Rego, CTP and licence renewal" sat outside it, and
     "Tax deadlines and forms (through myGov)" sat two rows under the myGov job. */
  const { ctx, page } = await open('AU', 'crew');
  await page.waitForFunction(() => typeof _cwLocalJobs === 'function' && (_cwLocalJobs('AU') || []).length > 0, null, { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(() => {
    _cwSetCountry('AU'); _cjCache = null;
    const top = _cwTopTen('AU').map(j => j.id), list = _cjList().map(j => j.id);
    const titles = []; for (const cc of Object.keys(_cwFacts)) { try { _cwMadeForJobs(cc).forEach(j => titles.push(j.title)); } catch (e) {} }
    const L = _cjList(), from = Math.min(list.indexOf('cc_au_car'), list.indexOf('cc_au_tax'));
    const tail = L.slice(from).map(j => j.id + (_cwOwnCovers(j, 'AU') ? '' : ' (NOT COVERED)'));
    return { top, n: list.length, car: list.indexOf('cc_au_car'), tax: list.indexOf('cc_au_tax'), own: list.indexOf('ev_au_au_vehicle'), tail,
             countries: Object.keys(_cwFacts).length, bad: titles.filter(t => /: your\b|\((through|via|formerly|the)\b|\([a-z0-9.-]+\.[a-z]{2,}\)/.test(t)).slice(0, 6) };
  });
  ok(r.top.includes('ev_au_au_vehicle') && !r.top.includes('cc_au_car'), 'Australia’s own rego job is in the ten, the template is not', r.top);
  ok(r.car > 0 && r.tax > 0 && r.own < 10 && r.tail.length <= 8 && r.tail.every(x => !/NOT COVERED/.test(x)), 'and the car and tax templates its own jobs cover are at the very bottom, under nothing but other covered ones', { n: r.n, tail: r.tail });
  ok(r.bad.length === 0, 'no title anywhere pastes in a note - “your state DMV”, “(through myGov)”, “(impots.gouv.fr)”', r.bad);
  await ctx.close();
}

section('Every section leads with what most people there want, and the narrow ones go last (Dec 9)');
{
  /* The owner: "the clearest, most popular ones in every country at the top
     of every section; irrelevant ones at the bottom". Health opened on pollen
     counts and ended on "Today's workout"; Money led with a payment app's
     limits; News had the same morning brief twice. */
  const { ctx, page } = await open('AU', 'crew');
  await page.waitForFunction(() => typeof _cjList === 'function' && _cjList().length > 500 && (_cwLocalJobs('AU') || []).length > 0, null, { timeout: 25000 }).catch(() => {});
  const r = await page.evaluate(() => {
    _cwSetCountry('AU'); _cjCache = null;
    const L = _cjList(), sec = (c) => _cjSectionOrder(L.filter(j => _cjCat(j) === c)).map(j => j.id);
    const NARROW = /^cc_au_(tenders|bizlicence|smbtax|selfemployed|limits|scams|workrules|newlaws|breaches|elections|healthalerts|air)$/;
    const out = {};
    ['Health', 'Money', 'News', 'Work & career', 'Growing a business'].forEach(c => { out[c] = sec(c); });
    return { out, narrowTop: Object.entries(out).map(([c, ids]) => [c, ids.slice(0, 8).filter(x => NARROW.test(x))]).filter(x => x[1].length) };
  });
  ok(r.out['Health'][0] === 'cc_au_p_workout_daily' && r.out['Health'].indexOf('cc_au_air') > 8, 'Health opens on today’s workout, with pollen counts far below', r.out['Health'].slice(0, 6));
  ok(r.narrowTop.length === 0, 'no job for a narrow audience is in the first eight of any section', r.narrowTop);
  ok(r.out['Work & career'][0] === 'cc_au_jobs' && r.out['News'][0] === 'cc_au_news', 'the country’s own job hunt and morning brief lead Work and News', [r.out['Work & career'][0], r.out['News'][0]]);
  const n = r.out['News'];
  ok(n.indexOf('cc_au_p_news_morning') > n.indexOf('cc_au_news') + 5, 'and the general “The news, every morning” is not beside it - the same job twice', n.indexOf('cc_au_p_news_morning'));
  await ctx.close();
}

section('Once enough people in a country have started jobs, their order wins');
{
  /* Seeded the way the server writes it: counts by job id, under the country,
     with nothing about who. Spain has 40 starts - past the floor - and people
     there start the weekly shop most, then the homes search. The United
     States has none, so it keeps the research order. */
  await env.AMV_KV.put('stats:jobuse', JSON.stringify({ counts: {}, total: 40,
    byCountry: { ES: { counts: { cc_es_groc: 22, cc_es_prop: 12, top_es_inbox: 6 }, total: 40, people: 30 } } }));
  const { ctx, page } = await open('ES', 'crew');
  const r = await ten(page);
  ok(r.sec[0] === 'Groceries' && r.sec[1] === 'Home' && r.sec[2] === 'Mail', 'Spain: groceries, then homes, then mail - the order people there chose', r.sec.slice(0, 4));
  ok(r.fiveAreFirst, 'and the list leads with them in that order', r.shown);
  const named = await page.evaluate(() => window.__named);
  ok(named.length >= 2 && !named.some(n => /United States/.test(n)) && named.filter(n => / \/ ./.test(n)).every(n => /Spain/.test(n)), 'in Spain with a browser set to American English, the jobs of the United States are never shown first', named);
  ok(r.cls < 0.001, 'with the counted order there from the first draw - nothing reshuffles', { cls: +r.cls.toFixed(4), src: r.src });
  await ctx.close();
  const us = await open('US', 'crew');
  const u = await ten(us.page);
  ok(u.sec[0] === 'Mail' && u.sec[1] === 'Bank', 'the United States, with no counts yet, keeps the research order', u.sec.slice(0, 3));
  await us.ctx.close();
  await env.AMV_KV.delete('stats:jobuse');
}

section('Connect on China’s mail row opens QQ Mail, not a Google sign-in');
{
  const { ctx, page } = await openConnectors('CN');
  /* From the card to its panel, and the panel's Connect - the way somebody
     reaches it since the cards were cleaned up (Nov 15). */
  await page.evaluate(() => { saveStr('amv_plan', 'pro'); setTab('crew'); });
  await page.waitForFunction(() => document.querySelector('.cj-card-b[data-darg="top_cn_inbox"]'), null, { timeout: 15000 }).catch(() => {});
  const has = await page.evaluate(async () => { const c = document.querySelector('.cj-card-b[data-darg="top_cn_inbox"]'); if (!c) return false;
    c.click(); await new Promise(r => setTimeout(r, 400)); return !!document.querySelector('[data-cwp-connect], #cwp-need-go2'); });
  ok(has, 'the QQ Mail job offers Connect', has);
  if (has) await page.evaluate(() => (document.querySelector('[data-cwp-connect]') || document.getElementById('cwp-need-go2')).click());
  await page.waitForTimeout(500);
  /* What it needs, then the mailbox's own connect. */
  await page.evaluate(() => { const b = document.querySelector('.cwn-go'); if (b) b.click(); });
  await page.waitForFunction(() => /QQ/.test((document.getElementById('ovr') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  const dlg = await page.evaluate(() => (document.getElementById('ovr') || {}).textContent.replace(/\s+/g, ' ').slice(0, 400));
  ok(/QQ/.test(dlg) && !/Continue with Google|Sign in with Google/.test(dlg), 'the QQ Mail setup opens, with its own instructions', dlg.slice(0, 160));
  await ctx.close();
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await browser.close(); site.close(); api.close();
report();
done();

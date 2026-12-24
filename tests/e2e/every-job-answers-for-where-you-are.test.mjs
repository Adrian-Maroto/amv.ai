/* EVERY JOB ANSWERS FOR WHERE YOU ARE, AND CONNECTORS SHOWS WHAT IS USED THERE.

   Asked for: in each country, 105+ of the most common jobs - the five written
   for that country plus the hundred below it, each one working from that
   country's own sources (which, since Dec 9, the screen no longer lists) -
   and, on Connectors, the things people in that country use, so they
   can connect them. Measured with the real Worker behind a real server, told
   the request comes from Spain, in a browser set to en-US.

   Three things only a browser can say:
     · the jobs are Spain's own work (the Renta, Mercadona, the AEAT), not a
       flag on a generic list - and name no source nobody chose;
     · they arrive without moving anything;
     · Connectors offers Connect only for what really connects there. A Spanish
       bank gets Notify me, never a button that looks like it links money. */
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
      /* What moved, by name: a bare text node used to report as "", so a
         failure said nothing about its cause. */
      window.__src.push((e.sources || []).map(x => { const n = x.node; if (!n) return '?'; if (n.nodeType === 3) { const p = n.parentElement && n.parentElement.closest('[id],[class]'); return 'text "' + n.textContent.trim().slice(0, 20) + '" in ' + (p ? (p.id || p.className) : '?'); } return n.id || n.className; }).join(' | ').slice(0, 160)); } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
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
  /* The chat first, whole. Asked for while its loader still stood there, Connections turned that loader into its
     own, and the page's movement was counted for it - which a browser never does when a person pressed. */
  await page.waitForTimeout(300);
  await page.waitForFunction(() => !document.querySelector('#vc-load.on'), null, { timeout: 15000 });
  await page.evaluate(() => { window.__cls = 0; window.__src = []; setTab('integrations'); });
  return { ctx, page };
}
/* A JOB SAYS WHAT YOU GET, NOT WHERE IT LOOKS (owner, Dec 9). The line naming
   a country's sources ("In Spain: InfoJobs · SEPE", "Weather warnings from the
   National Weather Service") was on the cards, then in the panel; the owner
   asked for it to go. The research did not go with it: the server still adds
   the country's starting points to every run, which the section below that
   switches a job on reads in the instruction itself. */
const panels = (page, ids) => page.evaluate(async (ids) => {
  const out = {};
  for (const id of ids) {
    cwPeek(id); await new Promise(r => setTimeout(r, 120));
    const o = document.getElementById('ovr');
    out[id] = { open: !!o.querySelector('#cwp-bg-h'), where: /Where it looks/.test(o.textContent || '') || !!o.querySelector('.cwp-loc') };
    closeOvr();
  }
  return out;
}, ids);
/* Where AMV reads the weather and the news is not what anybody switches a job
   on for, so no title or description may name it. Taken from the country's
   own facts, so the check is about the names that would really have shown.
   The country catalogue's per-service jobs (ccKind) are left out on purpose:
   "Morning brief from El País" is one card per newspaper, switched on by
   somebody who reads that paper - the name is what it is about. */
const sourceNamed = (page, cc) => page.evaluate((cc) => {
  const f = _cwFacts[cc] || {};
  const names = [String(f.weather || '').replace(/\s*\([^)]*\)/g, '').replace(/^the\s+/i, '')]
    .concat(String(f.news || '').split(/\s*,\s*/)).map(x => x.trim()).filter(x => x.length > 3);
  const hits = _cjList().filter(j => !j.ccKind && names.some(n => String(j.title).includes(n) || String(j.desc || '').includes(n))).map(j => j.title);
  return { names, hits: hits.slice(0, 5), n: _cjList().length };
}, cc);
const LOC_IDS = ['job_hunt', 'tax_catch', 'groceries', 'salary_bench', 'morning_brief'];

section('Crew, from Spain: a job says what you get, not where it looks');
{
  const { ctx, page } = await open('ES', 'crew');
  await page.waitForFunction(() => typeof _cwFacts !== 'undefined' && _cwFacts.ES && (_cwMadeForJobs('ES') || []).length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const P = await panels(page, LOC_IDS);
  ok(Object.values(P).every(v => v.open), 'each job’s panel opens', P);
  ok(!Object.values(P).some(v => v.where), 'and none of them lists where it looks', P);
  const plain = await page.evaluate(() => document.querySelectorAll('.cw-job-loc').length);
  ok(plain === 0, 'nor does any card', plain);
  const src = await sourceNamed(page, 'ES');
  ok(src.names.length >= 2 && src.n >= 100 && src.hits.length === 0, 'no title or description names Spain’s weather service or news outlets', src);
  const cls = await page.evaluate(() => ({ v: window.__cls, s: window.__src.slice(0, 4) }));
  ok(cls.v < 0.001, 'and Spain’s jobs arrive without moving the page', { cls: +cls.v.toFixed(4), src: cls.s });
  const run = await page.evaluate(() => typeof _cwCountryGuess === 'function' ? _cwCountryGuess() : '');
  ok(run === 'ES', 'and a job switched on here is created for Spain', run);
  await ctx.close();
}

section('Crew, from Spain, on a phone');
{
  const { ctx, page } = await open('ES', 'crew', 390);
  await page.waitForFunction(() => typeof _cwFacts !== 'undefined' && _cwFacts.ES, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const P = await panels(page, ['job_hunt']);
  ok(P.job_hunt.open && !P.job_hunt.where, 'the same plain panel on a phone', P);
  const cls = await page.evaluate(() => ({ v: window.__cls, s: window.__src.slice(0, 4) }));
  ok(cls.v < 0.001, 'and nothing moves there either', { cls: +cls.v.toFixed(4), src: cls.s });
  const wide = await page.evaluate(async () => { cwPeek('job_hunt'); await new Promise(r => setTimeout(r, 150)); const w = document.documentElement.scrollWidth - innerWidth; closeOvr(); return w; });
  ok(wide <= 0, 'and no line pushes the page sideways', wide);
  await ctx.close();
}

section('Crew, from Spain: Spain’s own jobs lead the list');
{
  const { ctx, page } = await open('ES', 'crew');
  await page.waitForFunction(() => typeof _cjList === 'function' && (_cwMadeForJobs('ES') || []).length > 0 && (_cwLocalJobs('ES') || []).length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const list = _cjList();
    const titles = list.slice(0, 60).map(j => j.title);
    return { head: (document.getElementById('cx-jobs-h') || {}).textContent || '', titles,
             made: (_cwMadeForJobs('ES') || []).length, firstIds: list.slice(0, 12).map(j => j.id),
             uni: _cwUniversalJobs().map(j => j.id), cls: window.__cls, src: (window.__src || []).slice(0, 6) };
  });
  ok(/Spain/.test(r.head), 'headed for Spain', r.head);
  ok(r.made >= 12, 'with a dozen or more of Spain’s own jobs', r.made);
  ok(r.titles.some(t => /Renta/.test(t)) && r.titles.some(t => /DNI|NIE/.test(t)),
     'Spain’s own work - the Renta and the DNI, written for Spain, near the top', r.titles.slice(0, 12));
  ok(r.titles.some(t => /AEAT|Mercadona/.test(t)), 'and the AEAT and Mercadona among them', r.titles.filter(t => /AEAT|Mercadona/.test(t)).slice(0, 3));
  ok(!r.firstIds.some(id => r.uni.includes(id)), 'nothing that is the same everywhere ahead of them', r.firstIds);
  ok(r.cls < 0.001, 'and the list arrives without moving the page', { cls: +r.cls.toFixed(4), src: r.src });
  const id = await page.evaluate(() => { const b = document.querySelector('#cj-grid .cj-card-b'); return b && b.dataset.darg; });
  await page.click('#cj-grid .cj-card-b');
  await page.waitForFunction(() => /Renta|Mercadona|AEAT|Hacienda|Santander|BBVA|Caixa|Spain/.test((document.getElementById('ovr') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  const peek = await page.evaluate(() => (document.getElementById('ovr') || {}).textContent || '');
  ok(/Renta|Mercadona|AEAT|Hacienda|Santander|BBVA|Caixa|Spain/.test(peek), 'pressing a card opens what it does, in Spain’s terms', { id, t: peek.slice(0, 120) });
  await ctx.close();
}

section('Switching one on creates real work for Spain');
{
  const { ctx, page } = await openConnectors('ES');
  await page.evaluate(() => { saveStr('amv_plan', 'pro'); setTab('crew'); });
  await page.waitForFunction(() => typeof _cjList === 'function' && _cjList().some(j => j.id === 'cc_es_jobs'), null, { timeout: 15000 }).catch(() => {});
  /* Found the way somebody would: searched for. */
  await page.evaluate(() => { const j = _cjList().find(x => x.id === 'cc_es_jobs'); const q = document.getElementById('cx-q'); q.value = j.title; q.dispatchEvent(new Event('input', { bubbles: true })); });
  const sel = '#cj-grid .cw-toggle[data-darg="cc_es_jobs"]';
  await page.waitForSelector(sel, { timeout: 15000 }).catch(() => {});
  const id = await page.evaluate((sel) => { const b = document.querySelector(sel); return b ? b.dataset.darg : ''; }, sel);
  ok(id === 'cc_es_jobs', 'Spain’s job hunt has a switch', id);
  const before = created.length;
  await page.click(sel);
  const box = await page.waitForSelector('#ovr input:not([type=time]), #ovr textarea', { timeout: 5000 }).catch(() => null);
  ok(!!box, 'it asks what work, before it runs on nothing');
  if (box) { await box.fill('junior accountant in Valencia, full-time'); await page.click('#ovr button.bp'); }
  for (let i = 0; i < 40 && created.length === before; i++) await page.waitForTimeout(150);
  const c = created[created.length - 1] || {};
  ok(created.length > before, 'and the server is asked to create it', created.length - before);
  ok(/InfoJobs/.test(c.detail || '') && /Spain/.test(c.detail || ''), 'with Spain’s own job sites in the instruction', String(c.detail || '').slice(0, 140));
  ok(/junior accountant in Valencia/.test(c.detail || ''), 'and what they said they want', String(c.detail || '').slice(-120));
  ok(c.country === 'ES' && c.srcId === 'cc_es_jobs', 'for Spain, counted as this job', { country: c.country, srcId: c.srcId });
  await ctx.close();
}

section('Crew, from the United States: the same jobs, for the United States');
{
  const { ctx, page } = await open('US', 'crew');
  await page.waitForFunction(() => typeof _cwFacts !== 'undefined' && _cwFacts.US && (_cwMadeForJobs('US') || []).length > 0, null, { timeout: 15000 }).catch(() => {});
  const t = await page.evaluate(() => _cjList().map(j => j.title));
  ok(t.some(x => /\bIRS\b/.test(x)) && !t.some(x => /InfoJobs|Mercadona/.test(x)), 'the tax job is the IRS’s, and nothing of Spain’s', t.filter(x => /IRS/.test(x)).slice(0, 2));
  const src = await sourceNamed(page, 'US');
  ok(/National Weather Service/.test(src.names.join()) && src.hits.length === 0, 'and the National Weather Service is named nowhere on it', src);
  await ctx.close();
}

section('Another country: Mexico’s jobs, chosen from the top');
{
  const { ctx, page } = await open('ES', 'crew');
  await page.waitForSelector('#cw-where[data-dact="cjCountry"]', { timeout: 15000 });
  await page.click('#cw-where');
  await page.waitForSelector('#ccp-list', { timeout: 10000 });
  await page.fill('#ccp-q', 'mexico');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Mexico/.test((document.getElementById('cx-jobs-h') || {}).textContent || '') && (_cwMadeForJobs('MX') || []).length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ h: document.getElementById('cx-jobs-h').textContent,
    titles: _cjList().map(j => j.title) }));
  ok(/Mexico/.test(r.h), 'the list is headed for Mexico', r.h);
  ok(r.titles.length >= 100 && r.titles.some(t => /SAT/.test(t)) && !r.titles.some(t => /InfoJobs|Mercadona/.test(t)), 'and Mexico’s own jobs, none of Spain’s', r.titles.filter(t => /SAT/.test(t)).slice(0, 3));
  await page.click('#cj-grid .cj-card-b');
  await page.waitForFunction(() => ((document.getElementById('ovr') || {}).textContent || '').length > 40, null, { timeout: 5000 }).catch(() => {});
  ok(((await page.evaluate(() => (document.getElementById('ovr') || {}).textContent || '')).length > 40), 'which open from there too');
  await ctx.close();
}

section('Connections, from Spain: Spain’s services are used, never falsely connected');
{
  /* "Services in Spain" was a card and a dialog of its own, removed at the
     owner's word (Nov 15) - Spain's services now sit in the topics they
     belong to. What still has to hold: a service AMV cannot connect is used
     in AMV's own browser and says so, and nothing offers to link a bank it
     cannot link. */
  const { ctx, page } = await openConnectors('ES');
  await page.waitForFunction(() => document.querySelector('#app .cc-svc'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const d = await page.evaluate(() => ({
    text: document.getElementById('vc').textContent.replace(/\s+/g, ' '),
    svc: [...document.querySelectorAll('#app .cc-svc')].map(c => ({ n: (c.querySelector('.int-name') || {}).textContent, b: (c.querySelector('.int-act') || {}).textContent.trim(), k: c.dataset.cc, act: (c.querySelector('.int-act button') || {}).dataset?.dact })),
    cls: window.__cls, src: (window.__src || []).slice(0, 4),
  }));
  ok(!/Services in Spain|Popular in Spain/.test(d.text), 'no "Services in" or "Popular in" Spain block', '');
  /* Build 26 audit A024, A041: a country's directory entry is research, not a
     connection, and a bank is listed only as a named institution with its own
     tested sign-in - so Connections draws none of Spain's services and no
     generic bank card. */
  ok(d.svc.length === 0, 'Connections lists none of Spain’s directory services - not a connection', d.svc.length);
  ok(!/Link a bank|Bank account/.test(d.text), 'and offers no generic bank card', '');
  ok(d.cls < 0.001, 'and learning the country moved nothing on the page', { cls: +d.cls.toFixed(4), src: d.src });
  await ctx.close();
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await browser.close(); site.close(); api.close();
report();
done();

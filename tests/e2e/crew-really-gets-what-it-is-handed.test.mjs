/* WORK HANDED TO CREW IS WORKED ON (Dec 22).

   "Hand off to: crew" put a card in Needs your approval and said "Handed off to
   your Crew agent". Nothing ever read that card. Approving it did nothing, and the
   next look at the server's list removed it - so the work was gone, and the last
   thing the person had been told was that somebody was doing it.

   Every half of that is held here against the real server: what reaches it, that the
   schedule really runs it and the answer comes back to this account, that one press
   is one job, and that a refusal - too long, no plan, no connection - takes nothing
   out of the form. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const asked = [];
const outbound = makeOutbound();
outbound.on(/model\.example/, (_u, opts) => {
  try { asked.push(JSON.parse(String(opts.body || '{}'))); } catch (e) { asked.push({}); }
  return { content: [{ type: 'text', text: 'Three suppliers compared. The second is the cheapest at 41 a week.' }], usage: { input_tokens: 10, output_tokens: 10 } };
});
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9241', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
  AMV_COUNTER: withAuthOps({
    idFromName: (n) => n,
    get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body), cur = vals.get(n) || 0;
      if (b.op === 'reserve') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: vals.get(n) })); }
      if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return new Response(JSON.stringify({ value: vals.get(n) })); }
      if (b.op === 'get') return new Response(JSON.stringify({ value: cur }));
      if (b.op === 'rateCheck') { vals.set(n, cur + 1); return new Response(JSON.stringify({ allowed: true })); }
      return new Response(JSON.stringify({ allowed: true, value: cur }));
    } }),
  }),
});

const L = await bootLive({ env, outbound, port: 9241 });
const { page } = L;
const EMAIL = 'hands@example.com', KV = env.AMV_KV;
const readKV = async (k) => { const v = await KV.get(k); try { return v ? JSON.parse(v) : null; } catch (e) { return v; } };
const jobs = async () => ((await readKV('auto:' + EMAIL)) || { items: [] }).items;
const plan = async (p) => { await KV.put('ent:' + EMAIL, JSON.stringify({ plan: p, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' })); await page.evaluate(async () => { try { await syncEntitlement(); } catch (e) {} }); };

await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Hands'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
  window.__toasts = []; const t0 = window.toast; window.toast = (m, k, d) => { window.__toasts.push(String(m)); return t0(m, k, d); };
}, EMAIL);
await plan('ultra');

/* The form, filled the way a person fills it, and its own button. */
const fill = async (title, notes, to) => {
  await page.evaluate(() => { S._hoPulled = null; saveStr('amv_handoff_draft', ''); setTab('handoff'); });
  await page.waitForSelector('#ho-title', { timeout: 10000 });
  await page.fill('#ho-title', title); await page.fill('#ho-ctx', notes || ''); await page.fill('#ho-to', to || 'crew');
  await page.evaluate(() => { window.__toasts.length = 0; });
};
const send = () => page.evaluate(async () => { await hoSend(); await new Promise(r => setTimeout(r, 150)); return { toast: window.__toasts.slice(), tab: S.tab, title: (document.getElementById('ho-title') || {}).value, notes: (document.getElementById('ho-ctx') || {}).value, sent: _hoOut().map(h => ({ t: h.title, s: h.status, job: h.job || '' })), wait: (_cwApprovals() || []).length }; });

section('Handed over, it is a job on the server with the work in it');
let jobId = '';
{
  /* With a conversation attached: an agent reads text, so it goes as text. */
  await page.evaluate(() => {
    S.convs = [{ id: 'cv1', title: 'Bakery suppliers', at: Date.now(), msgs: [{ r: 'u', c: 'We use Miller and Sons at 55 a week for flour.' }, { r: 'a', c: 'Noted. Do you want it compared with two others?' }] }].concat(S.convs || []);
  });
  await fill('Compare flour suppliers', 'Look at Miller and Sons and two others near Leeds.', 'crew');
  await page.evaluate(async () => { await _hoPullConv('cv1'); });
  const r = await send(), list = await jobs(), it = list[0] || {};
  jobId = it.id || '';
  ok(list.length === 1 && it.repeat === 'once' && it.active === true && it.approval === 'auto', 'one job, for once, switched on, delivering without a second question', list);
  ok(/^Compare flour suppliers\n\nLook at Miller and Sons and two others near Leeds\./.test(it.detail || '') && /55 a week for flour/.test(it.detail || ''), 'and it carries the title, the notes and the conversation itself', it.detail);
  ok(it.next <= Date.now() + 90e3, 'due now, not tomorrow', { next: it.next, now: Date.now() });
  ok(r.toast.some(t => t === 'Crew is working on it. The result arrives in Crew.') && r.tab === 'handoffs' && r.sent[0].s === 'crew' && r.sent[0].job === jobId, 'only then is it said to be with Crew, and the sent handoff names the job', r);
  ok(r.wait === 0, 'and nothing is put in Needs your approval, where nobody was reading it', r.wait);
}

section('And it is really worked on, with the answer back in this account');
{
  const pend = [];
  await L.worker.scheduled({ cron: '* * * * *' }, env, { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} });
  await L.worker.scheduled({ cron: '*/5 * * * *' }, env, { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} });
  await Promise.all(pend);
  const rec = await readKV('auto:' + EMAIL), res = (rec.results || []).find(x => x.autoId === jobId) || {};
  ok(asked.length === 1 && JSON.stringify(asked[0].messages || '').includes('55 a week for flour'), 'the engine was asked once, with what was handed over', asked.length);
  ok(/The second is the cheapest at 41 a week/.test(res.out || ''), 'and its answer is kept as this job’s result', res);
  const seen = await page.evaluate(async () => { await _autoRefresh(); setTab('crew'); await new Promise(r => setTimeout(r, 900)); return document.getElementById('vc').innerText.replace(/\s+/g, ' '); });
  ok(/cheapest at 41 a week|Compare flour suppliers/.test(seen), 'where it was said to arrive: on the Crew screen', seen.slice(0, 700));
}

section('One press is one job, even when it is pressed twice');
{
  await fill('Second one', 'Only once.', 'crew');
  const before = (await jobs()).length;
  await page.evaluate(async () => { await Promise.all([hoSend(), hoSend(), hoSend()]); });
  const now = await jobs();
  ok(now.length === before + 1 && now.filter(x => /^Second one/.test(x.detail)).length === 1, 'three presses at once made one job', now.map(x => x.detail.slice(0, 20)));
}

section('Too long is refused with both numbers, and nothing leaves the form');
{
  const long = 'x'.repeat(8100);
  await fill('A long brief', long, 'Crew');
  const before = (await jobs()).length, r = await send();
  ok(r.toast.length === 1 && /^That is 8,114 characters, and Crew takes up to 8,000 at a time\./.test(r.toast[0]), 'how long it is, and how long it may be', r.toast);
  ok(r.tab === 'handoff' && r.title === 'A long brief' && r.notes === long && (await jobs()).length === before && !r.sent.some(h => h.t === 'A long brief'), 'the form is as it was, and no job and no sent card exist', { tab: r.tab, title: r.title });
}

section('A plan that does not include it is told so, in the server’s words, and keeps the form');
{
  await plan('free');
  await fill('On the free plan', 'Please do this.', 'crew');
  const before = (await jobs()).length, r = await send();
  ok(r.toast.some(t => /part of Pro/.test(t)) && !r.toast.some(t => /working on it/.test(t)), 'the reason, and no claim that it started', r.toast);
  ok(r.tab === 'handoff' && r.notes === 'Please do this.' && (await jobs()).length === before, 'the form is kept, and nothing was made', r);
  /* In the person's language, from the same answer. */
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); window.__toasts.length = 0; await hoSend(); });
  const shown = await page.evaluate(() => [...document.querySelectorAll('#toast-wrap *')].map(x => x.textContent).join(' | '));
  ok(/forma parte de Pro/.test(shown), 'and in Spanish it is said in Spanish', shown.slice(0, 300));
  await page.evaluate(() => { saveStr('amv_lang', 'en'); });
  await plan('ultra');
}

section('No connection: nothing is claimed and nothing is lost');
{
  await fill('While offline', 'Keep this.', 'crew');
  const before = (await jobs()).length;
  await page.evaluate(() => { window.__f = AMV_API._fetch; AMV_API._fetch = async () => { throw new TypeError('Failed to fetch'); }; });
  const r = await send();
  await page.evaluate(() => { AMV_API._fetch = window.__f; });
  ok(r.toast.length === 1 && r.toast[0] === 'Crew could not take it just now, so nothing was handed over. Everything is still in the form.', 'it says nothing was handed over, without the browser’s own words for it', r.toast);
  ok(r.tab === 'handoff' && r.title === 'While offline' && r.notes === 'Keep this.' && (await jobs()).length === before, 'and it is all still there', r);
  const again = await send();
  ok(again.toast.some(t => /working on it/.test(t)) && (await jobs()).length === before + 1, 'pressed again once it is back, it goes', again.toast);
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('crew-really-gets-what-it-is-handed') > 0) process.exitCode = 1;
done();

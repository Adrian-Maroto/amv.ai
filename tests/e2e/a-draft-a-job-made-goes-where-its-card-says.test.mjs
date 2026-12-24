/* A DRAFT A JOB MADE, FROM THE SERVER TO THE SCREEN AND BACK (Dec 22).

   The server makes a draft with everything a person needs before saying yes: what
   it does, the one address it goes to, that an email cannot be called back, how
   long it waits. The page's sync kept five of those fields. So the card said "You
   can undo this" about an email, "AMV cannot tell how old this is", and the button
   answered "Done" - and every suite was green, because each one seeded a card the
   way the screen liked it instead of asking the server for one.

   Nothing is seeded here. A job is set up on the real server, its schedule runs it,
   and what the person sees, changes, approves and rejects is what came out. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

let answer = 'Hello,\n\nThe boiler is fixed. The bill is 120.';
const mailed = [];
const outbound = makeOutbound();
outbound.on(/model\.example/, () => ({ content: [{ type: 'text', text: answer }], usage: { input_tokens: 10, output_tokens: 10 } }));
outbound.on(/resend/i, (_u, opts) => { mailed.push(JSON.parse(String(opts.body || '{}'))); return { id: 'em_1' }; });
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9243', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>',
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
const L = await bootLive({ env, outbound, port: 9243 });
const { page } = L;
const EMAIL = 'draft@example.com';
const DB = await liveDB();
const waiting = async () => ((await DB.get(env, 'approvals', EMAIL)) || { items: [] });

await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
  window.__toasts = []; const t0 = window.toast; window.toast = (m, k, d) => { window.__toasts.push(String(m)); return t0(m, k, d); };
  window.__mail = []; document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) { e.preventDefault(); window.__mail.push(a.href); } }, true);
}, EMAIL);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
await page.evaluate(async () => { try { await syncEntitlement(); } catch (e) {} });

/* A job that asks first and ends in an email, set up through the page's own call
   and run by the schedule. Each run leaves one draft. */
let n = 0;
const run = async (goal) => {
  const id = await page.evaluate(async (g) => (await _mcScheduleServer({ goal: g, sched: { cad: 'weekly', days: [1], hour: 8, minute: 0 }, approval: 'require', notify: 'email' })).id, goal);
  const rec = await DB.get(env, 'auto', EMAIL); rec.items.find(x => x.id === id).next = Date.now() - 6e4 - (n++); await DB.put(env, 'auto', EMAIL, rec);
  const pend = [], ctx = { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
  await L.worker.scheduled({ cron: '*/5 * * * *' }, env, ctx); await Promise.all(pend);
  return id;
};
const show = async () => { await page.evaluate(async () => { closeOvr(); await _crewSyncLive(); setTab('crew'); }); await page.waitForSelector('.apv-card', { timeout: 12000 }).catch(() => {}); };
const card = () => page.evaluate(() => { const c = document.querySelector('.apv-card'); return c && { id: c.dataset.apvId, text: c.innerText.replace(/\s+/g, ' '), go: (c.querySelector('.apv-approve') || {}).textContent }; });
const toasts = () => page.evaluate(() => window.__toasts.splice(0));
const confirm = async () => { await page.waitForSelector('#modal-ok', { timeout: 6000 }); const words = await page.evaluate(() => document.getElementById('modal-box').innerText); await page.click('#modal-ok'); return words; };

section('The card says what approving does, from what the server wrote');
await run('Every Monday write a note to the landlord about the boiler and email it to me.');
await show();
{
  const kept = (await waiting()).items[0], c = await card();
  ok(kept.actionType === 'send' && kept.destination === EMAIL && kept.reversible === false, 'the server’s own draft: an email, to this account, that cannot be taken back', kept);
  ok(c.id === kept.id && c.go === 'Approve & send' && c.text.includes('Approve this to have AMV email it to you.') && c.text.includes('It goes to: ' + EMAIL), 'the card says it is an email and names the one address', c);
  ok(/An email cannot be called back/.test(c.text) && /Expires in \d+ days/.test(c.text) && !/undo|how old/i.test(c.text), 'that it cannot be undone, and how long it waits', c.text);
}

section('The preview is the whole text, and nothing it cannot do is offered');
{
  await page.click('.apv-card .apv-preview');
  await page.waitForFunction(() => /The bill is 120/.test((document.getElementById('pvw-bg') || {}).innerText || ''), null, { timeout: 8000 });
  const t = await page.evaluate(() => document.getElementById('pvw-bg').innerText.replace(/\s+/g, ' '));
  ok(t.includes('The boiler is fixed. The bill is 120.') && t.includes('It goes to: ' + EMAIL), 'every word, and where it goes', t.slice(0, 500));
  await page.click('.pvw .crw-win-f [data-dact="apvEdit"]');
  await page.waitForSelector('#ape-body');
  const f = await page.evaluate(() => ({ fields: [...document.querySelectorAll('#ape-bg input, #ape-bg textarea, #ape-bg select')].filter(x => x.offsetParent).map(x => x.id), by: document.getElementById('sto-by').selectedOptions[0].textContent, said: document.querySelector('#ape-bg .ape-next').textContent }));
  ok(JSON.stringify(f.fields) === '["sto-by","ape-title","ape-body"]' && f.by === 'To me, by email (' + EMAIL + ')' && f.said.includes(EMAIL), 'the editor has where it goes (to them, until they choose otherwise), a title and the words - and no time, which would not be kept', f);
}

section('What is changed is what is sent, to the one address, once');
{
  await page.fill('#ape-body', 'Hello,\n\nThe boiler is fixed. The bill is 95.');
  await page.click('[data-dact="_apvEditSave"]');
  await page.waitForFunction(() => window.__toasts.some(t => /Changes saved/.test(t)), null, { timeout: 8000 });
  ok((await waiting()).items[0].result.body.includes('The bill is 95'), 'the edit is on the server, not only on this screen', (await waiting()).items[0].result);
  await toasts();
  await page.click('.apv-approve');
  const q = await confirm();
  ok(q.includes('Approve this to have AMV email it to you.') && q.includes('It goes to: ' + EMAIL), 'the question names the draft and the address', q.slice(0, 300));
  await page.waitForFunction(() => window.__toasts.length > 0, null, { timeout: 8000 });
  const said = await toasts();
  ok(said[0] === 'Sent to ' + EMAIL, 'and the answer says where it went', said);
  ok(mailed.length === 1 && JSON.stringify(mailed[0].to).includes(EMAIL) && /The bill is 95/.test(JSON.stringify(mailed[0])) && !/The bill is 120/.test(JSON.stringify(mailed[0])), 'one email, to this account, with the words as changed', mailed);
  ok((await waiting()).items.length === 0 && !(await page.evaluate(() => !!document.querySelector('.apv-card'))), 'and it waits nowhere any more', (await waiting()).items);
}

section('Rejected, then Return: it is back on the server, not only on the screen');
{
  await run('Every Monday write a note about the garden and email it to me.');
  await show(); await toasts();
  const id = (await card()).id;
  await page.click('.apv-card .apv-reject');
  await page.waitForSelector('.toast-act .toast-btn', { timeout: 5000 });
  ok((await waiting()).items.length === 0, 'rejected: off the server’s list', (await waiting()).items);
  await page.click('.toast-act .toast-btn');
  await page.waitForFunction(() => window.__toasts.some(t => /Brought back/.test(t)), null, { timeout: 5000 });
  await page.evaluate(async () => { await _crewSyncLive(); });
  const c = await card();
  ok((await waiting()).items[0]?.id === id && c && c.id === id && c.text.includes('It goes to: ' + EMAIL), 'the server has it, and the next look at the list still shows it, whole', c);
  /* Rejected for good: once the notice is gone nothing of it is kept. */
  await page.click('.apv-card .apv-reject');
  await page.waitForFunction(() => !document.querySelector('.apv-card'), null, { timeout: 5000 });
  await page.waitForTimeout(7600); await L.settle();
  ok(!JSON.stringify(await waiting()).includes(id), 'and rejected for good, nothing of it is left when the notice closes', await waiting());
}

section('A draft this device made outlives a look at the server’s list');
{
  /* The words come from the engine; this is about what happens to them after. */
  await page.evaluate(async () => { window.aiComplete = async () => 'Hi Ana,\n\nThe keys are ready.'; await _recurMakeApproval({ id: 'a1', goal: 'Write to ana@example.com about the keys', sched: { cad: 'weekly', days: [1], hour: 8 }, next: Date.now() }); });
  const made = await page.evaluate(() => _cwApprovals().map(a => ({ id: a.id, srv: !!a.srv, t: a.actionType, d: a.destination })));
  await show(); await toasts();
  const c = await card();
  ok(made.length === 1 && !made[0].srv && c && c.id === made[0].id, 'the sync keeps it: nobody else has a copy', { made, c });
  ok(!!c && c.go === 'Open in your mail app' && /AMV cannot send this one itself/.test(c.text) && !/Approve & send/.test(c.text), 'and it says AMV cannot send it, with the way to', c);
  await page.click('.apv-card .apv-approve', { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => window.__toasts.length > 0, null, { timeout: 5000 }).catch(() => {});
  const r = await page.evaluate(() => ({ mail: window.__mail.slice(), left: _cwApprovals().length, said: window.__toasts.splice(0) }));
  ok(r.mail.length === 1 && r.mail[0].startsWith('mailto:ana') && /stays here until you remove it/.test(r.said[0] || '') && r.left === 1, 'opened in the person’s own mail app, claimed as nothing more, and kept', r);
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-draft-a-job-made-goes-where-its-card-says') > 0) process.exitCode = 1;
done();

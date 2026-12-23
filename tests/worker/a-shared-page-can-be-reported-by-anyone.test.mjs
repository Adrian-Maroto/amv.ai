/* A SHARED PAGE CAN BE REPORTED BY ANYONE (Nov 29 2026).

   A shared conversation (/c/<id>) is public, and most of the people who open
   one have no AMV account. Its only report link was a mailto that existed
   only when SUPPORT_EMAIL was set - so on most deployments an abusive page
   could not be reported at all. Through the real router:
     - the page carries a plain form (no script, no account) to /c/<id>/report;
     - a report needs a reason, is stored once per reporter, and keeps no
       address - only a one-way hash;
     - three different reporters hide the page, which then says it is under
       review; the operator restores it, or removes it;
     - one address cannot send report after report. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'sharereport.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', ADMIN_TOKEN: 'admin-secret-for-this-suite-only-0123456789',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'rateCheck'){ vals.set(n, cur + 1); return r({ allowed: cur + 1 <= b.limit, count: cur + 1 }); }
    if (b.op === 'claim'){ if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete(n); return r({ ok: true }); }
    if (b.op === 'incr'){ vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
const ID = 'abcdefghij0123456789xy';
await W.DB.put(env, 'share', ID, { title: 'A shared answer', msgs: [{ r: 'u', c: 'hello' }, { r: 'a', c: 'hi there' }], owner: 'sam@example.com', at: Date.now(), listed: false });
const page = async () => { const r = await W.default.fetch(new Request('https://api.amv.test/c/' + ID), env, ctx); return { status: r.status, html: await r.text() }; };
const send = async (ip, fields) => {
  const r = await W.default.fetch(new Request('https://api.amv.test/c/' + ID + '/report', { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip }, body: new URLSearchParams(fields).toString() }), env, ctx);
  return { status: r.status, html: await r.text() };
};

section('The page carries a report form that needs no account');
{
  const p = await page();
  ok(p.status === 200 && /<form method="post" action="abcdefghij0123456789xy\/report">/.test(p.html), 'a plain form, posting to this page’s report address', p.status);
  /* On the real AMV the server is under /api. Said from the page's own address, it is right at both. */
  const to = (page) => new URL((p.html.match(/<form method="post" action="([^"]+)"/) || [])[1], page).href;
  ok(to('https://api.amv.test/c/' + ID) === 'https://api.amv.test/c/' + ID + '/report' && to('https://amv.test/api/c/' + ID) === 'https://amv.test/api/c/' + ID + '/report', 'and right wherever the server stands', to('https://amv.test/api/c/' + ID));
  ok(/<select id="rr" name="reason" required>/.test(p.html) && /Report this page/.test(p.html), 'with the reasons to choose from', true);
}

section('A report needs a reason, and keeps no address');
{
  const bad = await send('203.0.113.1', { reason: 'because' });
  ok(bad.status === 400 && /Choose a reason/.test(bad.html), 'no reason: sent back to choose one', bad.status);
  const r1 = await send('203.0.113.1', { reason: 'harassment', note: 'this targets someone' });
  ok(r1.status === 200 && /report was sent/.test(r1.html), 'a report is taken, and the reporter is thanked', r1.status);
  const again = await send('203.0.113.1', { reason: 'scam' });
  const rec = await W.DB.get(env, 'sharereport', ID);
  ok(again.status === 200 && rec.count === 1, 'the same reporter twice counts once', rec && rec.count);
  ok(!JSON.stringify(rec).includes('203.0.113.1'), 'and the record holds a hash, never the address', true);
}

section('Three different reporters hide it until the operator decides');
{
  await send('203.0.113.2', { reason: 'harassment' });
  const third = await send('203.0.113.3', { reason: 'illegal' });
  ok(/it is hidden while AMV looks at it/.test(third.html), 'the third is told the page is now hidden', third.html.slice(0, 200));
  const p = await page();
  ok(p.status === 404 && /being reviewed after reports/.test(p.html), 'and the page says it is under review', p.status);
  const adm = { 'X-Admin-Token': env.ADMIN_TOKEN, Authorization: 'Bearer ' + env.ADMIN_TOKEN, 'Content-Type': 'application/json' };
  const list = await W.default.fetch(new Request('https://api.amv.test/admin/reports', { method: 'POST', headers: adm, body: '{}' }), env, ctx);
  const ld = await list.json();
  ok((ld.shares || []).some(s => s.shareId === ID && s.count === 3), 'the operator sees it on the reports screen', ld.shares);
  const rest = await W.default.fetch(new Request('https://api.amv.test/admin/share-review', { method: 'POST', headers: adm, body: JSON.stringify({ id: ID, action: 'restore' }) }), env, ctx);
  ok(rest.status === 200 && (await page()).status === 200, 'restoring it brings the link back', rest.status);
  const nobody = await W.default.fetch(new Request('https://api.amv.test/admin/share-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ID, action: 'remove' }) }), env, ctx);
  ok(nobody.status === 403 && !!(await W.DB.get(env, 'share', ID)), 'and nobody without the operator token can decide', nobody.status);
}

section('One address cannot send report after report');
{
  let n = 0, limited = false;
  for (; n < 10 && !limited; n++) { const r = await send('203.0.113.9', { reason: 'other' }); if (r.status === 429) limited = true; }
  ok(limited && n <= 6, 'it is told to wait (after ' + n + ')', n);
}

report();
done();

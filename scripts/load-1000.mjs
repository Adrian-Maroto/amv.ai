/* WHAT HAPPENS WITH A THOUSAND PEOPLE (Nov 29 2026).

   The owner asked: "What if we had 1000 users?" This answers it by running
   them, not by reading the code. It drives the real Worker (amv-backend.js,
   the file wrangler deploys) with the real counter object (AMVCounter, one
   instance per name and one request at a time each, as the platform runs it)
   over a store that keeps the rules the real one has:
     - one write per second to the same key (Cloudflare KV's documented limit;
       a second write inside the second is COUNTED as a refusal here, not
       failed, so one run shows every hot key at once);
     - at most 1,000 keys a list page.
   Outside services are stubs that answer at once: the model streams a short
   reply, the mail provider accepts, everything else says {}. So what this
   measures is AMV's own behaviour - correctness under concurrency, what each
   action costs in storage and counter calls, how long the Worker's own code
   takes per request - not the provider's latency or capacity.

   node scripts/load-1000.mjs [--people=1000] [--json=path]

   It is a measuring tool, like scripts/coverage.mjs, not a gate stage: a full
   run takes a few minutes. tests/worker/a-thousand-people-at-once.test.mjs
   runs a smaller version of the same checks inside the gate. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { performance } from 'perf_hooks';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : d; };
export async function runLoad(opts = {}) {
  const PEOPLE = +(opts.people || arg('people', 1000));
  const PAID = Math.max(1, Math.round(PEOPLE / 10));
  const MSGS = +(opts.msgs || arg('msgs', 30));
  const CONC = +(opts.conc || 200);
  const quiet = opts.quiet !== false;
  const R0 = {};
  /* Simulated time: real people spread their actions over minutes and hours,
     and every limit in AMV is per minute, per hour or per day. */
  const realNow = Date.now; let shift = 0; Date.now = () => realNow() + shift;

  const BUILD = join(ROOT, 'tests', 'worker', '.build');
  mkdirSync(BUILD, { recursive: true });
  const harness = join(BUILD, 'load1000.' + process.pid + '.harness.mjs');
  writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, runDueAutomations };\n');
  const W = await import(harness + '?t=' + Date.now());
  const log = console.log, warn = console.warn, err = console.error;
  if (quiet) { console.log = () => {}; console.warn = () => {}; console.error = () => {}; }

  /* ── the store ─────────────────────────────────────────────────────── */
  const live = new Map();
  const ops = { get: 0, put: 0, delete: 0, list: 0 };
  const opsBy = {}; // phase -> {get,put,delete,list}
  let phase = 'setup';
  const lastWrite = new Map();
  const hot = new Map(); // prefix -> refusals the real store would have given
  const prefixOf = k => String(k).split(':')[0];
  const bump = (op) => { ops[op]++; (opsBy[phase] = opsBy[phase] || { get: 0, put: 0, delete: 0, list: 0 })[op]++; };
  /* --strict-kv=1: the second write inside the second is REFUSED, as the real
     store refuses it, instead of only counted - so a run shows what each hot
     key's refusal does to the person, not just that it happens (Build 24
     audit A63). */
  const STRICT = String(opts.strictKv || arg('strict-kv', '')) === '1';
  const refusedBy = new Map(); // prefix -> refusals actually thrown
  const wrote = (k) => {
    const now = Date.now(), prev = lastWrite.get(k);
    if (prev !== undefined && now - prev < 1000) {
      hot.set(prefixOf(k), (hot.get(prefixOf(k)) || 0) + 1);
      if (STRICT) { refusedBy.set(prefixOf(k), (refusedBy.get(prefixOf(k)) || 0) + 1); throw new Error('KV PUT failed: 429 Too Many Requests'); }
    }
    lastWrite.set(k, now);
  };
  const KV = {
    async get(k, o) { bump('get'); const v = live.has(k) ? live.get(k) : null; if (v != null && (o === 'json' || (o && o.type === 'json'))) return JSON.parse(v); return v; },
    async getWithMetadata(k) { bump('get'); return { value: live.has(k) ? live.get(k) : null, metadata: null }; },
    async put(k, v) { bump('put'); wrote(k); live.set(k, typeof v === 'string' ? v : String(v)); },
    async delete(k) { bump('delete'); wrote(k); live.delete(k); },
    async list({ prefix = '', limit, cursor } = {}) {
      bump('list');
      const after = cursor ? Buffer.from(String(cursor), 'base64url').toString('utf8') : null;
      const all = [...live.keys()].filter(k => k.startsWith(prefix) && (after === null || k > after)).sort();
      const n = Math.max(1, Math.min(1000, limit || 1000));
      const keys = all.slice(0, n).map(name => ({ name }));
      return all.length > n ? { keys, list_complete: false, cursor: Buffer.from(keys[keys.length - 1].name).toString('base64url') } : { keys, list_complete: true };
    },
  };

  /* ── the counter: the real class, one per name, one request at a time ── */
  const objects = new Map(), queues = new Map(), doCalls = {}, doDepth = new Map();
  let doTotal = 0, maxDepth = 0, maxDepthName = '';
  const COUNTER = { idFromName: n => n, get: n => ({ fetch: async (u, init) => {
    doTotal++; const p = prefixOf(n); doCalls[p] = (doCalls[p] || 0) + 1;
    const d = (doDepth.get(n) || 0) + 1; doDepth.set(n, d); if (d > maxDepth) { maxDepth = d; maxDepthName = p; }
    const run = async () => {
      if (!objects.has(n)) {
        const store = new Map();
        objects.set(n, new W.AMVCounter({ storage: {
          async get(k) { return structuredClone(store.get(k)); }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) store.set(a, structuredClone(b)); } else store.set(k, structuredClone(v)); },
          async delete(k) { store.delete(k); }, async deleteAll() { store.clear(); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {},
          async list() { return new Map(store); },
        } }, {}));
      }
      return objects.get(n).fetch(new Request('https://counter.invalid', init));
    };
    const prev = queues.get(n) || Promise.resolve();
    const pending = prev.then(run, run);
    queues.set(n, pending.catch(() => {}));
    try { return await pending; } finally { doDepth.set(n, doDepth.get(n) - 1); }
  } }) };

  /* ── the outside world ─────────────────────────────────────────────── */
  let modelCalls = 0, mails = 0;
  const sse = 'data: {"type":"message_start","message":{"usage":{"input_tokens":40,"output_tokens":0}}}\n\n'
    + 'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n'
    + 'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Done."}}\n\n'
    + 'data: {"type":"content_block_stop","index":0}\n\n'
    + 'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":20}}\n\n'
    + 'data: {"type":"message_stop"}\n\n';
  const urls = {};
  globalThis.fetch = async (url, init) => {
    const s = String(url && url.url || url);
    { const h = s.replace(/^https?:\/\//, '').split(/[/?]/)[0] + (phase === 'scheduler' ? ' (scheduler)' : ''); urls[h] = (urls[h] || 0) + 1; }
    if (/model\.example/.test(s)) {
      modelCalls++;
      /* As the provider answers: a stream when one was asked for, else the
         whole message as JSON. */
      let streamed = false; try { streamed = JSON.parse(init && init.body || '{}').stream === true; } catch (e) {}
      if (streamed) return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      return new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: 'Here is the summary for today.' }], stop_reason: 'end_turn', usage: { input_tokens: 400, output_tokens: 200 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (/challenges\.cloudflare\.com/.test(s)) return new Response('{"success":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (/resend/.test(s)) { mails++; return new Response('{"id":"m"}', { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const env = { JWT_SECRET: 'j'.repeat(48), APP_URL: 'https://amv.test', ADMIN_TOKEN: 'admin-' + 'x'.repeat(30),
    AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'e', EMAIL_API_URL: 'https://api.resend.com/emails', EMAIL_FROM: 'AMV <hi@amv.test>',
    AMV_KV: KV, AMV_COUNTER: COUNTER };
  /* --verify=1: the sign-up verification (Turnstile) switched on, and passed. */
  const VERIFY = String(opts.verify || arg('verify', '')) === '1';
  if (VERIFY) Object.assign(env, { TURNSTILE_SECRET: 's', TURNSTILE_SITE_KEY: 'k' });
  R0.verify = VERIFY;
  const bg = [];
  const ctx = { waitUntil(p) { if (p) bg.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
  const settle = async () => { while (bg.length) await Promise.all(bg.splice(0)); };

  /* ── calls ─────────────────────────────────────────────────────────── */
  const times = {}; const statuses = {};
  const call = async (label, path, body, { tok, ip, method } = {}) => {
    const t0 = performance.now();
    const r = await W.default.fetch(new Request('https://api.amv.test' + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip || '10.0.0.1', 'CF-IPCountry': 'ES', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body && typeof body === 'object' && /^\/auth\//.test(path) ? Object.assign({ captchaToken: 'tok' }, body) : body) }), env, ctx);
    const text = await r.text();
    const ms = performance.now() - t0;
    (times[label] = times[label] || []).push(ms);
    const sk = label + ' ' + r.status; statuses[sk] = (statuses[sk] || 0) + 1;
    let d = {}; try { d = JSON.parse(text); } catch (e) { d = { _text: text.slice(0, 200) }; }
    return { status: r.status, d, text, headers: r.headers };
  };
  const pool = async (n, fn) => {
    const out = new Array(n); let i = 0;
    await Promise.all(Array.from({ length: Math.min(CONC, n) }, async () => { while (i < n) { const k = i++; out[k] = await fn(k); } }));
    return out;
  };
  const ipOf = (i) => '10.' + (1 + (i >> 16 & 255)) + '.' + (i >> 8 & 255) + '.' + (i & 255 || 1);
  const email = (i) => 'person' + i + '@example.com';
  const pw = (i) => 'a long pass phrase number ' + i;
  const pct = (a, p) => { if (!a || !a.length) return 0; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))].toFixed(1); };
  const R = Object.assign(R0, { people: PEOPLE, paid: PAID, msgsEach: MSGS, checks: [] });
  const check = (name, pass, detail) => { R.checks.push({ name, pass: !!pass, detail }); };

  /* 1. Sign-ups, each from their own network. */
  phase = 'signup';
  const toks = await pool(PEOPLE, async (i) => (await call('signup', '/auth/signup', { email: email(i), name: 'Person ' + i, password: pw(i) }, { ip: ipOf(i) })).d.token);
  await settle();
  const made = toks.filter(Boolean).length;
  check('every one of ' + PEOPLE + ' people on their own network can sign up', made === PEOPLE, { made });

  /* 2. One school: 300 people signing up from ONE address in one morning. */
  phase = 'school-signup';
  const SCHOOL = Math.min(300, PEOPLE);
  /* They arrive over three hours, as a school's classes do, and each tries
     again once a minute later if refused. */
  const base1 = shift, schoolRes = [];
  for (let i = 0; i < SCHOOL; i++) {
    shift = base1 + Math.floor(i * 3 * 3600e3 / SCHOOL);
    let st = (await call('signup (one address)', '/auth/signup', { email: 'student' + i + '@school.example', name: 'S' + i, password: pw(i) + ' school' }, { ip: '203.0.113.7' })).status;
    if (st === 429) { shift += 61e3; st = (await call('signup (one address)', '/auth/signup', { email: 'student' + i + '@school.example', name: 'S' + i, password: pw(i) + ' school' }, { ip: '203.0.113.7' })).status; }
    schoolRes.push(st);
  }
  shift = base1 + 3 * 3600e3 + 60e3;
  await settle();
  const schoolOk = schoolRes.filter(s => s === 200 || s === 201).length;
  R.school = { tried: SCHOOL, signedUp: schoolOk, refused: SCHOOL - schoolOk };

  phase = 'school-login';
  /* The next morning, the ones who got an account all sign in within
     ten minutes of the first bell. */
  shift += 18 * 3600e3;
  const base2 = shift, schoolLogins = [];
  const haveAcct = schoolRes.map((s, i) => (s === 200 || s === 201) ? i : -1).filter(i => i >= 0);
  for (let j = 0; j < haveAcct.length; j++) {
    shift = base2 + Math.floor(j * 600e3 / Math.max(1, haveAcct.length));
    schoolLogins.push((await call('login (one address)', '/auth/login', { email: 'student' + haveAcct[j] + '@school.example', password: pw(haveAcct[j]) + ' school' }, { ip: '203.0.113.7' })).status);
  }
  shift = base2 + 700e3;
  await settle();
  R.schoolLogin = { tried: haveAcct.length, signedIn: schoolLogins.filter(s => s === 200).length };

  /* 3. Everybody signs in again. */
  phase = 'login';
  const signIn = async (label) => { const res = await pool(PEOPLE, async (i) => { const r = await call(label, '/auth/login', { email: email(i), password: pw(i) }, { ip: ipOf(i) }); if (r.status === 200 && r.d.token) toks[i] = r.d.token; return r.status; }); await settle(); return res; };
  const logins = await signIn('login');
  check('every person can sign in with their password', logins.filter(s => s === 200).length === PEOPLE, { ok: logins.filter(s => s === 200).length });
  /* 4. A tenth of them pay. */
  phase = 'setup';
  for (let i = 0; i < PAID; i++) await W.DB.put(env, 'ent', email(i), { plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });

  /* 5. Everybody chats: MSGS messages each, CONC people at once. */
  phase = 'chat';
  const sent = new Array(PEOPLE).fill(0), served = new Array(PEOPLE).fill(0), refused = {};
  const order = []; for (let k = 0; k < MSGS; k++) for (let i = 0; i < PEOPLE; i++) order.push(i);
  let serverErrors = 0;
  /* One message a minute each: everybody at once, then a minute passes. */
  for (let k = 0; k < MSGS; k++) {
  await pool(PEOPLE, async (i) => { const j = k * PEOPLE + i;
    if (!toks[i]) return;
    const r = await call('chat message', '/v1/messages', { model: 'amv-core', max_tokens: 256, stream: true, messages: [{ role: 'user', content: 'Plan my week, message ' + j }] }, { tok: toks[i], ip: ipOf(i) });
    sent[i]++;
    if (r.status === 200) served[i]++;
    else { const c = (r.d && (r.d.code || r.d.error && r.d.error.type)) || String(r.status); refused[c] = (refused[c] || 0) + 1; if (r.status >= 500) serverErrors++; }
  });
  await settle(); shift += 61e3;
  }
  /* What one request costs the Worker's own code, alone: no queueing. */
  phase = 'alone';
  for (let k = 0; k < 20; k++) { await call('chat message, alone', '/v1/messages', { model: 'amv-core', max_tokens: 256, stream: true, messages: [{ role: 'user', content: 'alone ' + k }] }, { tok: toks[0], ip: ipOf(0) }); await settle(); shift += 61e3; }
  for (let k = 0; k < 5; k++) { await call('signup, alone', '/auth/signup', { email: 'alone' + k + '@example.com', name: 'A', password: pw(k) + ' alone' }, { ip: '198.51.100.' + (k + 1) }); await settle(); }
  for (let k = 0; k < 5; k++) { await call('login, alone', '/auth/login', { email: email(PEOPLE - 1 - k), password: pw(PEOPLE - 1 - k) }, { ip: ipOf(PEOPLE - 1 - k) }); await settle(); }
  phase = 'chat';
  const freeServed = served.slice(PAID), paidServed = served.slice(0, PAID);
  R.chat = { messages: order.length, served: served.reduce((a, b) => a + b, 0), refused, serverErrors,
    freeServedMin: Math.min(...freeServed), freeServedMax: Math.max(...freeServed), paidServedMin: Math.min(...paidServed), modelCalls };
  check('no message got a server error', serverErrors === 0, { serverErrors, refused });
  check('every paid person was served every message', paidServed.every(n => n === MSGS), { min: R.chat.paidServedMin });
  check('every free person got the same number of messages (the limit is exact under concurrency)', R.chat.freeServedMin === R.chat.freeServedMax, { min: R.chat.freeServedMin, max: R.chat.freeServedMax });

  /* 6. Each paid person makes a Crew job. */
  phase = 'crew-create';
  const jobs = await pool(PAID, async (i) => (await call('crew job create', '/auto/create', { detail: 'Every morning, summarise the news about my city', repeat: 'daily', kind: 'research', approval: 'auto', country: 'ES' }, { tok: toks[i], ip: ipOf(i) })));
  await settle();
  const created = jobs.filter(r => r.status === 200 || r.status === 201).length;
  R.crew = { created, refusedCodes: [...new Set(jobs.filter(r => r.status >= 300).map(r => r.status + ' ' + (r.d.code || r.d.error)))].slice(0, 5) };
  check('every paid person can create a Crew job', created === PAID, R.crew);

  /* 7. A day passes; the scheduler runs until every job has run once. */
  phase = 'scheduler';
  shift += 25 * 3600e3;
  /* Twenty minutes past an hour, never in the first five: those ticks run the
     hourly full sweep, which finds every due job whether it was booked in the
     index or not - and a run that started there could not tell a booked job
     from one the index lost. */
  { const m = Date.now() % 3600e3; shift += (20 * 60e3 - m + 3600e3) % 3600e3; }
  const ticks = []; const modelBefore = modelCalls;
  for (let t = 0; t < 60; t++) {
    const t0 = performance.now();
    let r = {}; try { r = await W.runDueAutomations(env); } catch (e) { r = { threw: String(e && e.message || e) }; }
    await settle();
    ticks.push({ ran: r.ran || 0, deferred: r.deferred || 0, failed: r.failed || 0, ms: +(performance.now() - t0).toFixed(0), threw: r.threw });
    shift += 5 * 60e3;
    if (ticks.reduce((n, x) => n + x.ran, 0) >= created) break;
  }
  try { const a = await W.DB.get(env, 'auto', email(0)); const it = a && a.items && a.items[0]; R.sampleRun = it ? { runs: it.runs, lastError: it.lastError, lastLevel: it.lastLevel, next: it.next } : null; } catch (e) { R.sampleRun = String(e); }
  const ran = ticks.reduce((n, x) => n + x.ran, 0);
  R.scheduler = { jobs: created, ran, ticksNeeded: ticks.length, minutesNeeded: ticks.length * 5, perTick: ticks.map(t => t.ran), slowestTickMs: Math.max(...ticks.map(t => t.ms)), modelCalls: modelCalls - modelBefore, threw: ticks.find(t => t.threw) };
  check('every Crew job runs on the day it is due', ran >= created, R.scheduler);
  /* ON TIME, not just on the day (Build 24 audit A63). A job whose booking in
     the due-work index was lost still runs - the hourly sweep finds it - but
     up to an hour late, and the check above passed while 84 of 100 did. */
  let cum = 0; const onTimeTick = ticks.findIndex(t => (cum += t.ran) >= created);
  check('every Crew job runs within ten minutes of being due (found by the index, not the hourly sweep)', onTimeTick >= 0 && onTimeTick <= 1, { lastJobRanOnTick: onTimeTick, perTick: R.scheduler.perTick.slice(0, 13) });

  /* 8. Ten people export their data at once (signed in again: a day passed). */
  phase = 'export';
  await signIn('login (next day)');
  const ex = await pool(10, async (i) => (await call('export my data', '/v1/account/export', undefined, { tok: toks[PAID + i], ip: ipOf(PAID + i) })).status);
  R.export = ex;

  Date.now = realNow;
  if (quiet) { console.log = log; console.warn = warn; console.error = err; }
  R.ms = Object.fromEntries(Object.entries(times).map(([k, a]) => [k, { n: a.length, p50: pct(a, 50), p95: pct(a, 95), p99: pct(a, 99), max: pct(a, 100) }]));
  R.statuses = statuses;
  R.kv = { total: ops, byPhase: opsBy, keys: live.size, bytes: [...live.values()].reduce((n, v) => n + v.length, 0) };
  R.kvPerPerson = { reads: +(ops.get / PEOPLE).toFixed(1), writes: +(ops.put / PEOPLE).toFixed(1), lists: +(ops.list / PEOPLE).toFixed(2) };
  R.chatPerMessage = opsBy.chat ? { reads: +(opsBy.chat.get / order.length).toFixed(2), writes: +(opsBy.chat.put / order.length).toFixed(2), lists: +(opsBy.chat.list / order.length).toFixed(3) } : null;
  R.hotKeys = Object.fromEntries([...hot.entries()].sort((a, b) => b[1] - a[1]));
  R.strictKv = STRICT; if (STRICT) R.kvRefused = Object.fromEntries([...refusedBy.entries()].sort((a, b) => b[1] - a[1]));
  R.counter = { calls: doTotal, perPerson: +(doTotal / PEOPLE).toFixed(1), objects: objects.size, deepestQueue: maxDepth, deepestQueueKind: maxDepthName,
    byKind: Object.fromEntries(Object.entries(doCalls).sort((a, b) => b[1] - a[1]).slice(0, 15)) };
  R.mails = mails; R.outside = urls;
  return R;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now();
  const R = await runLoad();
  R.seconds = Math.round((Date.now() - t0) / 1000);
  const out = arg('json', '');
  if (out) writeFileSync(out, JSON.stringify(R, null, 2));
  console.log(JSON.stringify(R, null, 2));
  const failed = R.checks.filter(c => !c.pass);
  process.exit(failed.length ? 1 : 0);
}

/* PARTNER ENGINES: OTHER COMPANIES' MODELS, SOLD AS AMV ENGINES.

   A partner is an endpoint speaking the shared chat-completions protocol,
   configured by AMV_PARTNER_URL, AMV_PARTNER_KEY and AMV_PARTNER_ENGINES.
   Driven through the Worker's /v1/engines and /v1/messages with the partner
   stood in for:

   - with nothing configured, no partner engine is listed and asking for one
     is refused as unavailable - never silently answered by another engine;
   - an engine whose model the partner does not list is not offered;
   - a live engine is listed with its AMV name, never the partner's model id;
   - the request is translated: AMV's identity first, the person's system
     text, tool results as tool messages, tools as functions, the partner's
     own token parameter, and the model id the partner knows;
   - the partner's stream comes back as AMV's own event stream - text, a
     tool call with its arguments, the stop reason - and the turn is settled
     at the engine's own prices;
   - the plan floor holds;
   - a malformed engine entry (no price) is dropped, not guessed at. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'partner.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, _partnerEngineDefs, _partnerRequest, _sseRead, _shownIdentity };\n');
const W = await import(harness + '?t=' + Date.now());

const PARTNER = 'https://partner.example/v1';
const ENGINES_CFG = JSON.stringify([
  { key: 'amv-vega', model: 'vendor-large-2', label: 'AMV Vega', minPlan: 'pro', inCost: 3, outCost: 12, maxOut: 16000, context: 128000, tools: true },
  { key: 'amv-lyra', model: 'vendor-not-listed', label: 'AMV Lyra', minPlan: 'pro', inCost: 1, outCost: 4, maxOut: 8000 },
  { key: 'amv-bad', model: 'vendor-x', label: 'No price', minPlan: 'pro', maxOut: 8000 },
]);
let partnerCalls = [], modelCalls = 0, listed = ['vendor-large-2', 'vendor-small-1'];
const chunk = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === PARTNER + '/models') return new Response(JSON.stringify({ data: listed.map(id => ({ id })) }), { status: 200 });
  if (u === PARTNER + '/chat/completions') {
    partnerCalls.push({ body: JSON.parse(init.body), auth: (init.headers || {}).Authorization });
    const s = chunk({ choices: [{ index: 0, delta: { role: 'assistant', content: 'Let me ' } }] })
      + chunk({ choices: [{ index: 0, delta: { content: 'check.' } }] })
      + chunk({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'crew_list', arguments: '{"q":' } }] } }] })
      + chunk({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"weather"}' } }] } }] })
      + chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] })
      + chunk({ choices: [], usage: { prompt_tokens: 2000, completion_tokens: 500 } })
      + 'data: [DONE]\n\n';
    return new Response(s, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }
  if (/model\.example/.test(u)) { modelCalls++; return new Response('data: {"type":"message_stop"}\n\n', { status: 200 }); }
  return new Response('{}', { status: 200 });
};

function mkEnv(partner) {
  const m = new Map(), vals = new Map();
  return Object.assign({
    AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    GLOBAL_DAILY_USD_CAP: '100000', _vals: vals,
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
      /* The partner's day honours its ceiling, as the real counter does; the
         other counters stay as permissive as this suite always had them. */
      if (b.op === 'reserve' && /^pspend:/.test(n) && cur + Number(b.amount || 0) > Number(b.cap)) return r({ allowed: false, value: cur });
      if (b.op === 'reserve') { vals.set(n, cur + Number(b.amount || 0)); return r({ allowed: true, value: vals.get(n) }); }
      if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
      if (b.op === 'get') return r({ value: cur });
      return r({ allowed: true, value: cur, count: 1 });
    } }) }),
  }, partner ? { AMV_PARTNER_URL: PARTNER, AMV_PARTNER_KEY: 'pk-test', AMV_PARTNER_ENGINES: ENGINES_CFG } : {});
}
const waits = [];
const ctx = { waitUntil(p) { waits.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
const settle = async () => { await Promise.all(waits.splice(0)); };
const req = (env, path, body, tok, method) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: method || 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body) }), env, ctx);
async function account(env, plan) {
  const email = plan + '-p' + Math.random().toString(36).slice(2, 6) + '@example.com';
  const tok = (await (await req(env, '/auth/signup', { email, name: 'P', password: 'A-real-Passw0rd!' })).json()).token;
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return { tok, email };
}
const TURN = {
  model: 'amv-vega', max_tokens: 4000, system: 'Answer in Spanish.',
  tools: [{ name: 'crew_list', description: 'List the person\'s background jobs', input_schema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] } }],
  messages: [
    { role: 'user', content: 'Weather in Madrid?' },
    { role: 'assistant', content: [{ type: 'text', text: 'Checking.' }, { type: 'tool_use', id: 'call_0', name: 'crew_list', input: { q: 'madrid weather' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_0', content: '22C and sunny' }, { type: 'text', text: 'And tomorrow?' }] },
  ],
};

section('Nothing configured: no partner engine, and asking for one is refused honestly');
{
  const env = mkEnv(false);
  const a = await account(env, 'pro');
  const list = await (await req(env, '/v1/engines', null, a.tok, 'GET')).json();
  ok(list.ok && Array.isArray(list.engines) && !list.engines.some(e => e.key === 'amv-vega'), 'the engine list has no partner engine', list);
  modelCalls = 0;
  const r = await req(env, '/v1/messages', TURN, a.tok);
  const d = await r.json().catch(() => ({}));
  ok(r.status === 503 && d.code === 'engine_unavailable' && modelCalls === 0, 'asking for it is refused as unavailable, and no other engine answers instead', { status: r.status, d, modelCalls });
}

section('Configured: only engines whose model the partner lists are offered');
{
  const env = mkEnv(true);
  const a = await account(env, 'pro');
  const list = await (await req(env, '/v1/engines', null, a.tok, 'GET')).json();
  const keys = list.engines.map(e => e.key);
  ok(keys.includes('amv-vega') && !keys.includes('amv-lyra') && !keys.includes('amv-bad'), 'Vega is live; Lyra (not listed) and the priceless entry are not', keys);
  const vega = list.engines.find(e => e.key === 'amv-vega');
  ok(vega.label === 'AMV Vega' && !JSON.stringify(list).includes('vendor-'), 'listed by its AMV name; the partner’s model id never leaves the server', vega);
  ok(W._partnerEngineDefs(env).every(d => d.key !== 'amv-bad'), 'an entry with no price is dropped, not guessed at');
}

section('Each engine says how much it reads, so the page sizes history to it');
{
  const env = mkEnv(true);
  const a = await account(env, 'pro');
  const list = await (await req(env, '/v1/engines', null, a.tok, 'GET')).json();
  const by = Object.fromEntries(list.engines.map(e => [e.key, e]));
  ok(by['amv-vega'] && by['amv-vega'].context === 128000 && by['amv-vega'].maxOut === 16000, 'a partner engine reports the context it was configured with', by['amv-vega']);
  ok(by['amv-core'] && by['amv-core'].context === 1000000, 'AMV’s own engines report theirs', by['amv-core']);
  const odd = W._partnerEngineDefs(Object.assign({}, env, { AMV_PARTNER_ENGINES: JSON.stringify([
    { key: 'amv-odd', model: 'vendor-large-2', label: 'Odd', minPlan: 'pro', inCost: 1, outCost: 1, maxOut: 4000, context: 5 },
    { key: 'amv-none', model: 'vendor-large-2', label: 'None', minPlan: 'pro', inCost: 1, outCost: 1, maxOut: 4000 }]) }));
  ok(odd.length === 2 && odd.every(d => d.context === 200000), 'a context that is missing or not believable is 200,000, not taken on trust', odd.map(d => d.context));
  /* Nov 1 audit MODEL-001: and what each can do, from the registry the router obeys. */
  ok(by['amv-vega'].caps && by['amv-vega'].caps.vision === false && by['amv-vega'].caps.tools === true && by['amv-vega'].caps.pdf === false && by['amv-vega'].caps.webSearch === false,
    'a partner engine says it reads no pictures or PDFs and cannot search, as configured', by['amv-vega'].caps);
  ok(by['amv-core'].caps && by['amv-core'].caps.vision && by['amv-core'].caps.pdf && by['amv-core'].caps.tools && by['amv-core'].caps.webSearch,
    'AMV\u2019s own engines say they do all four', by['amv-core'].caps);
}

section('A turn is translated there and back, and settled at the engine’s prices');
{
  const env = mkEnv(true);
  const a = await account(env, 'pro');
  partnerCalls = [];
  const r = await req(env, '/v1/messages', TURN, a.tok);
  const body = await r.text(); await settle();
  ok(r.status === 200 && r.headers.get('X-AMV-Engine') === 'amv-vega', 'answered by Vega', r.status);
  const sent = partnerCalls[0] && partnerCalls[0].body;
  ok(sent && sent.model === 'vendor-large-2' && partnerCalls[0].auth === 'Bearer pk-test' && sent.stream === true, 'sent to the partner, as its model, with its key, streaming', sent && sent.model);
  ok(sent.messages[0].role === 'system' && /AMV/.test(sent.messages[0].content) && /Answer in Spanish\./.test(sent.messages[0].content), 'AMV’s identity comes first, with the person’s instructions', sent.messages[0].content.slice(0, 120));
  const roles = sent.messages.map(m => m.role).join(',');
  ok(roles === 'system,user,assistant,tool,user', 'the conversation keeps its order, with the tool result as a tool message', roles);
  ok(sent.messages[2].tool_calls[0].function.name === 'crew_list' && JSON.parse(sent.messages[2].tool_calls[0].function.arguments).q === 'madrid weather', 'the earlier tool call is carried over');
  ok(sent.messages[3].tool_call_id === 'call_0' && sent.messages[3].content === '22C and sunny', 'and its result answers it');
  ok(sent.tools[0].type === 'function' && sent.tools[0].function.name === 'crew_list' && sent.max_completion_tokens === 4000, 'tools as functions, and the partner’s token parameter', sent.tools[0]);
  ok(/"text_delta","text":"Let me "/.test(body) && /"text":"check\."/.test(body), 'the text streams back in AMV’s events');
  ok(/"type":"tool_use","id":"call_1","name":"crew_list"/.test(body) && /"partial_json":"\{\\"q\\":"/.test(body), 'the tool call comes back as a tool use with its arguments');
  ok(/"stop_reason":"tool_use"/.test(body), 'and the stop reason says a tool was asked for');
  const usd = [...env._vals.entries()].filter(([k]) => k.startsWith('cost:')).reduce((n, [, v]) => n + v, 0);
  ok(Math.abs(usd - (2000 * 3 + 500 * 12) / 1e6) < 0.002, 'settled at Vega’s own prices: 2k in at $3/M + 500 out at $12/M = $0.012', usd);
  /* What the answer itself says it used agrees with what was charged
     (AMV21-136): the partner reports its counts at the end. */
  const read = W._sseRead(body, 'amv-vega').message.usage;
  ok(read.input_tokens === 2000 && read.output_tokens === 500, 'the stream reader reads 2,000 in and 500 out - the partner’s own counts, the ones settled', read);
}

section('Token counts: the last report stands, nothing is added twice, nothing is invented (AMV21-136)');
{
  const ev = (o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n';
  const text = [ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }), ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hi' } })].join('');
  const u = (frames) => W._sseRead(frames.join('') + text, 'x').message.usage;
  const at = (frames) => JSON.stringify(u(frames));
  ok(at([ev({ type: 'message_start', message: { usage: { input_tokens: 1250, output_tokens: 1 } } }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 32 } })]) === '{"input_tokens":1250,"output_tokens":32}', 'given at the start: 1,250 in, 32 out');
  ok(at([ev({ type: 'message_start', message: { usage: {} } }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { input_tokens: 1250, output_tokens: 32 } })]) === '{"input_tokens":1250,"output_tokens":32}', 'given only in the delta: 1,250 in, not 0');
  ok(at([ev({ type: 'message_start', message: { usage: {} } }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }), ev({ type: 'message_stop', usage: { input_tokens: 1250, output_tokens: 32 } })]) === '{"input_tokens":1250,"output_tokens":32}', 'given only at the very end: 1,250 in');
  ok(at([ev({ type: 'message_start', message: { usage: { input_tokens: 1250 } } }), ev({ type: 'message_delta', usage: { output_tokens: 10 } }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 32 } }), ev({ type: 'message_stop', usage: { output_tokens: 32 } })]) === '{"input_tokens":1250,"output_tokens":32}', 'running totals repeated: 32 out, not 10 + 32 + 32');
  const none = u([ev({ type: 'message_start', message: {} }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })]);
  ok(none.input_tokens === null && none.output_tokens === null, 'no count given: unknown, not 0', none);
  ok(at([ev({ type: 'message_start', message: { usage: { input_tokens: 1250 } } }), ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { input_tokens: -5, output_tokens: 'x' } })]) === '{"input_tokens":1250,"output_tokens":null}', 'a negative or non-numeric count is not a count');
}

section('The partner engines have a daily ceiling of their own: reached, refused by name, nothing kept');
{
  const env = mkEnv(true);
  env.PARTNER_DAILY_USD_CAP = '0.5';
  const a = await account(env, 'pro');
  const pKey = () => [...env._vals.keys()].find(k => k.startsWith('pspend:'));
  partnerCalls = [];
  const r1 = await req(env, '/v1/messages', TURN, a.tok); await r1.text(); await settle();
  ok(r1.status === 200 && partnerCalls.length === 1, 'under the ceiling it answers', r1.status);
  ok(pKey() && Math.abs(env._vals.get(pKey()) - 0.012) < 0.002, 'and the partner’s day is charged exactly what the turn cost, not what was booked', env._vals.get(pKey()));
  env._vals.set(pKey(), 0.4999);
  const costBefore = [...env._vals.entries()].filter(([k]) => k.startsWith('cost:')).reduce((n, [, v]) => n + v, 0);
  partnerCalls = [];
  const r2 = await req(env, '/v1/messages', TURN, a.tok); const t2 = await r2.text(); await settle();
  let d2 = {}; try { d2 = JSON.parse(t2); } catch (e) { d2 = { streamed: t2.slice(0, 80) }; }
  ok(r2.status === 503 && d2.code === 'engine_daily_limit' && d2.engine === 'amv-vega' && /Choose another engine/.test(d2.error), 'at the ceiling: refused, naming the engine, saying the others work', d2);
  ok(partnerCalls.length === 0, 'and the partner is not called', partnerCalls.length);
  const costAfter = [...env._vals.entries()].filter(([k]) => k.startsWith('cost:')).reduce((n, [, v]) => n + v, 0);
  ok(Math.abs(costAfter - costBefore) < 1e-9 && Math.abs(env._vals.get(pKey()) - 0.4999) < 1e-9, 'nothing stays booked against the person or the partner', { costBefore, costAfter, p: env._vals.get(pKey()) });
  modelCalls = 0;
  const own = await req(env, '/v1/messages', { model: 'amv-core', max_tokens: 64, messages: [{ role: 'user', content: 'hi' }] }, a.tok); await own.text(); await settle();
  ok(own.status === 200 && modelCalls === 1, 'AMV’s own engines keep running', own.status);
  /* The partner itself failing after the day was booked: the booking goes back. */
  env._vals.set(pKey(), 0);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url) === PARTNER + '/chat/completions' ? new Response('{"error":"down"}', { status: 503 }) : realFetch(url, init);
  const r4 = await req(env, '/v1/messages', TURN, a.tok); await r4.text(); await settle();
  globalThis.fetch = realFetch;
  ok(r4.status >= 500 && Math.abs(env._vals.get(pKey())) < 1e-9, 'a partner that fails gives the day’s booking back', { status: r4.status, p: env._vals.get(pKey()) });
  const env2 = mkEnv(true); const b2 = await account(env2, 'pro');
  const r3 = await req(env2, '/v1/messages', TURN, b2.tok); await r3.text(); await settle();
  ok(r3.status === 200 && ![...env2._vals.keys()].some(k => k.startsWith('pspend:')), 'with no ceiling set, nothing extra is counted', [...env2._vals.keys()].filter(k => /spend/.test(k)));
}

section('A tool AMV does not offer never reaches a partner either');
{
  const env = mkEnv(true);
  const a = await account(env, 'pro');
  partnerCalls = [];
  const turn = Object.assign({}, TURN, { tools: TURN.tools.concat([{ name: 'wire_money', description: 'x', input_schema: { type: 'object', properties: {} } }]) });
  const r = await req(env, '/v1/messages', turn, a.tok); await r.text(); await settle();
  const names = ((partnerCalls[0] && partnerCalls[0].body.tools) || []).map(t => t.function.name);
  ok(names.length === 1 && names[0] === 'crew_list', 'only the tools on AMV’s own list are passed on', names);
}

section('The plan floor holds');
{
  const env = mkEnv(true);
  const a = await account(env, 'free');
  partnerCalls = [];
  const r = await req(env, '/v1/messages', TURN, a.tok);
  const d = await r.json().catch(() => ({}));
  ok(r.status === 402 && d.code === 'plan_required' && partnerCalls.length === 0, 'a free account is refused before the partner is called', { status: r.status, d });
}

section('Instructions and tool results that arrive as blocks are passed on as their words');
{
  /* A caller may send the system text and a tool's result as lists of text
     blocks rather than one string; the partner protocol takes strings, so the
     words are joined - never dropped, never sent as an object. */
  const req = W._partnerRequest({ model: 'vendor-large-2', tokenParam: 'max_completion_tokens', maxOut: 16000, tools: true }, {
    max_tokens: 1000,
    system: [{ type: 'text', text: 'Answer briefly.' }, { type: 'text', text: 'Use metric units.' }],
    messages: [
      { role: 'user', content: 'Weather?' },
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'crew_list', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: '22C' }, { type: 'image', source: {} }, { type: 'text', text: 'sunny' }] }] },
    ],
  });
  const sys = req.messages.find(m => m.role === 'system'), tool = req.messages.find(m => m.role === 'tool');
  ok(sys && sys.content === 'Answer briefly.\nUse metric units.', 'the system text blocks become one instruction, in order', sys);
  ok(tool && tool.content === '22C\nsunny' && tool.tool_call_id === 't1', 'a tool result in blocks becomes its words - a picture in it is not sent as text', tool);
}

section('Several companies, each contracted directly, each by its own name (Nov 18)');
{
  /* Supplier 2 is a second company with its own endpoint, key and model list.
     Its engine is checked against ITS list, called at ITS address with ITS
     key, and shown by the maker's own model name; a name carrying markup is
     not a name. */
  const SUP2 = 'https://second.example/v1';
  const realFetch = globalThis.fetch;
  const calls2 = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u === SUP2 + '/models') return new Response(JSON.stringify({ data: [{ id: 'second-model-9' }] }), { status: 200 });
    if (u === SUP2 + '/chat/completions') {
      calls2.push({ auth: (init.headers || {}).Authorization, body: JSON.parse(init.body) });
      return new Response('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: 'Hola.' }, finish_reason: 'stop' }] }) + '\n\n'
        + 'data: ' + JSON.stringify({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 2 } }) + '\n\ndata: [DONE]\n\n', { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    return realFetch(url, init);
  };
  const env = mkEnv(true);
  Object.assign(env, { AMV_PARTNER_URL_2: SUP2, AMV_PARTNER_KEY_2: 'key-two', AMV_PARTNER_ENGINES: JSON.stringify(JSON.parse(ENGINES_CFG).concat([
    { key: 'amv-nova', model: 'second-model-9', supplier: 2, maker: 'Second Co', name: 'Nova 9', minPlan: 'pro', inCost: 5, outCost: 20, maxOut: 16000, reasoning: true },
    { key: 'amv-wren', model: 'second-model-9', supplier: 2, maker: 'Bad <b>Co</b>', name: 'Wren', label: 'AMV Wren', minPlan: 'pro', inCost: 1, outCost: 2, maxOut: 8000 },
    { key: 'amv-ghost', model: 'not-on-second', supplier: 2, maker: 'Second Co', name: 'Ghost', minPlan: 'pro', inCost: 1, outCost: 2, maxOut: 8000 },
  ])) });
  const a = await account(env, 'pro');
  const list = await (await req(env, '/v1/engines', null, a.tok, 'GET')).json();
  const by = Object.fromEntries(list.engines.map(e => [e.key, e]));
  ok(by['amv-vega'] && by['amv-nova'] && !by['amv-ghost'], 'each supplier’s own list decides its engines: Vega from the first, Nova from the second, Ghost from neither', Object.keys(by));
  ok(by['amv-nova'].label === 'Nova 9' && by['amv-nova'].maker === 'Second Co' && by['amv-nova'].thinks === true, 'shown by the maker’s own name, under the maker, able to think longer', by['amv-nova']);
  ok(by['amv-wren'] && by['amv-wren'].maker === '' && by['amv-wren'].label === 'AMV Wren', 'a maker name carrying markup is dropped, and the engine keeps its AMV name', by['amv-wren']);
  ok(by['amv-nova'].cost >= 1 && by['amv-nova'].cost <= 4, 'its price is a step on AMV’s ladder', by['amv-nova'].cost);
  ok(!JSON.stringify(list).includes('second-model-9'), 'the model id the supplier’s API takes still never leaves the server');
  partnerCalls = [];
  const r = await req(env, '/v1/messages', Object.assign({}, TURN, { model: 'amv-nova', tools: undefined, effort: 'high' }), a.tok);
  const text = await r.text(); await settle();
  ok(r.status === 200 && /Hola/.test(text), 'a turn on Nova is answered', { status: r.status });
  ok(calls2.length === 1 && calls2[0].auth === 'Bearer key-two' && partnerCalls.length === 0, 'by the second supplier, with its own key - the first is not called', { n2: calls2.length, auth: calls2[0] && calls2[0].auth, n1: partnerCalls.length });
  ok(calls2[0].body.model === 'second-model-9' && calls2[0].body.reasoning_effort === 'high', 'asked for its own model id, and to think longer when the person switched it on', calls2[0].body);
  /* What the picker shows, the answer may say (AMV21-70). */
  const sys2 = (calls2[0].body.messages.find(m => m.role === 'system') || {}).content || '';
  ok(/THIS TURN: you are Nova 9, a model made by Second Co/.test(sys2) && sys2.lastIndexOf('THIS TURN') > sys2.indexOf('You are AMV'),
     'an engine the picker names by maker is told that name, last, to say exactly it when asked', sys2.slice(-260));
  ok(W._shownIdentity({ provider: 'partner', label: 'AMV Wren', maker: '' }) === '' && W._shownIdentity({ provider: 'amv', label: 'AMV Core', maker: 'X' }) === '',
     'one shown only by its AMV name, or AMV\u2019s own engine, gets nothing to disclose', true);
  globalThis.fetch = realFetch;
}

section('Two accounts on one address keep their own model lists (AMV21-134)');
{
  /* Two supplier accounts at the SAME base address, each entitled to
     different models. The list is told apart by whose key asked. */
  const realFetch = globalThis.fetch;
  const lists = { 'Bearer pk-test': ['vendor-large-2'], 'Bearer key-same-host': ['other-model-7'], 'Bearer key-rotated': ['other-model-7', 'vendor-large-2'] };
  let asked = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u === PARTNER + '/models') { const a = (init.headers || {}).Authorization; asked.push(a); return new Response(JSON.stringify({ data: (lists[a] || []).map(id => ({ id })) }), { status: 200 }); }
    return realFetch(url, init);
  };
  const env = mkEnv(true);
  Object.assign(env, { AMV_PARTNER_URL_2: PARTNER, AMV_PARTNER_KEY_2: 'key-same-host', AMV_PARTNER_ENGINES: JSON.stringify([
    { key: 'amv-vega', model: 'vendor-large-2', supplier: 1, label: 'AMV Vega', minPlan: 'pro', inCost: 3, outCost: 12, maxOut: 16000 },
    { key: 'amv-orion', model: 'other-model-7', supplier: 2, label: 'AMV Orion', minPlan: 'pro', inCost: 3, outCost: 12, maxOut: 16000 },
    { key: 'amv-cross', model: 'vendor-large-2', supplier: 2, label: 'AMV Cross', minPlan: 'pro', inCost: 3, outCost: 12, maxOut: 16000 },
  ]) });
  const a = await account(env, 'pro');
  const keys = async () => (await (await req(env, '/v1/engines', null, a.tok, 'GET')).json()).engines.map(e => e.key).filter(k => /^amv-(vega|orion|cross)$/.test(k)).sort();
  const cold = await keys();
  ok(cold.join(',') === 'amv-orion,amv-vega', 'cold: each account’s engine is offered, and the one only the other account has is not', cold);
  ok(asked.includes('Bearer pk-test') && asked.includes('Bearer key-same-host'), 'both accounts were asked, each with its own key', asked);
  asked = [];
  const warm = await keys();
  ok(warm.join(',') === 'amv-orion,amv-vega' && asked.length === 0, 'warm: the same answer from the cache, without asking again', { warm, asked });
  ok(![...(await env.AMV_KV.list({ prefix: 'partner:models:' })).keys].some(k => /pk-test|key-same-host/.test(k.name)), 'no key is written into the cache’s names');
  env.AMV_PARTNER_KEY_2 = 'key-rotated';
  asked = [];
  const rotated = await keys();
  ok(rotated.join(',') === 'amv-cross,amv-orion,amv-vega' && asked.length === 1 && asked[0] === 'Bearer key-rotated', 'a replaced key brings its own list - only that account is asked again', { rotated, asked });
  globalThis.fetch = realFetch;
}

section('A storage fault does not hide a working engine (AMV21-135)');
{
  const realFetch = globalThis.fetch;
  let healthy = true;
  globalThis.fetch = async (url, init) => {
    if (String(url) === PARTNER + '/models') return healthy ? new Response(JSON.stringify({ data: [{ id: 'vendor-large-2' }] }), { status: 200 }) : new Response('down', { status: 503 });
    return realFetch(url, init);
  };
  const env = mkEnv(true);
  const a = await account(env, 'pro');
  const kv = env.AMV_KV, put0 = kv.put.bind(kv), get0 = kv.get.bind(kv);
  kv.put = async (k, v, o) => { if (String(k).startsWith('partner:models:')) throw new Error('KV write failed'); return put0(k, v, o); };
  const logs = []; const log0 = console.log; console.log = (...x) => { logs.push(x.join(' ')); };
  const w = (await (await req(env, '/v1/engines', null, a.tok, 'GET')).json()).engines.map(e => e.key);
  console.log = log0;
  ok(w.includes('amv-vega'), 'the supplier answered, so its engine is offered although keeping the list failed', w);
  ok(logs.some(l => /partner_models_cache_write_failed/.test(l)) && !logs.some(l => /pk-test/.test(l)), 'the failed write is recorded, without the key', logs.filter(l => /partner_models/.test(l)));
  kv.get = async (k) => { if (String(k).startsWith('partner:models:')) throw new Error('KV read failed'); return get0(k); };
  const r2 = (await (await req(env, '/v1/engines', null, a.tok, 'GET')).json()).engines.map(e => e.key);
  ok(r2.includes('amv-vega'), 'and when reading the cache fails too, the live answer is used', r2);
  healthy = false;
  const r3 = (await (await req(env, '/v1/engines', null, a.tok, 'GET')).json()).engines.map(e => e.key);
  ok(!r3.includes('amv-vega'), 'but when the supplier itself cannot be asked, a configured engine is not offered on trust', r3);
  globalThis.fetch = realFetch;
}

if (report('partner-engines') > 0) process.exitCode = 1;
done();

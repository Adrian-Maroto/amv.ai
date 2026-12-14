/* A RUN KEEPS GOING WITHOUT THE TAB (Dec 12; research register F002, F006,
   F007, F017). Driven through the Worker's own routes and the run object's
   own alarm, against a REAL cloud bridge (bridge/amv-bridge.mjs --cloud) in a
   temporary folder, with only the model provider stood in:
     · a run's commands really run in the person's cloud workspace, and the
       model's next round is told what they printed;
     · every event has the next number, so a reader that comes back asks for
       what is after the last one it saw and gets exactly that, in order;
     · Stop ends it before the next round, and no model call follows;
     · a step that was in flight when the last attempt died is not run again,
       and says so;
     · a path that climbs out of the project is refused without touching it;
     · another account's run reads exactly like no run; a free plan, a bad
       folder and a deployment without the binding are refused first. */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { spawn } from 'child_process';
import { createServer } from 'net';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'runs.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());

const KEY = 'cloud-computer-key-for-the-runs-suite-0123456789abcd';
const running = [];
process.on('exit', () => { for (const c of running) try { c.kill('SIGKILL'); } catch (e) {} });
const freePort = () => new Promise(res => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const machines = new Map(); let execCalls = 0;
function machine(name) { if (!machines.has(name)) machines.set(name, start()); return machines.get(name); }
async function start() {
  const box = mkdtempSync(join(tmpdir(), 'amv-run-')); const port = await freePort();
  const c = spawn(process.execPath, [join(ROOT, 'bridge', 'amv-bridge.mjs'), box, '--cloud'], { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { AMV_CLOUD_KEY: KEY, PORT: String(port) }) });
  running.push(c); let out = ''; c.stdout.on('data', b => { out += b; });
  for (let i = 0; i < 80 && !/ready on port/.test(out); i++) await new Promise(r => setTimeout(r, 100));
  return { port, box };
}
const COMPUTER = { idFromName: (n) => ({ name: n, toString() { return n; } }), get: (id) => ({ id, async fetch(req) {
  const m = await machine(String(id.name)); const path = new URL(req.url).pathname;
  if (path === '/amv-bridge/exec') execCalls++;
  return fetch('http://127.0.0.1:' + m.port + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AMV-Bridge-Token': req.headers.get('X-AMV-Bridge-Token') || '' }, body: await req.text() });
} }) };

/* The run object, with storage and an alarm that the suite fires by hand. */
class Storage {
  constructor() { this.m = new Map(); this.alarm = null; }
  async get(k) { return this.m.has(k) ? structuredClone(this.m.get(k)) : undefined; }
  async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) this.m.set(a, structuredClone(b)); } else this.m.set(k, structuredClone(v)); }
  async delete(k) { return this.m.delete(k); }
  async list({ prefix = '', start = '', limit = Infinity, reverse = false } = {}) { const keys = [...this.m.keys()].sort(); if (reverse) keys.reverse(); const out = new Map(); for (const k of keys) { if (!k.startsWith(prefix) || k < start) continue; if (out.size >= limit) break; out.set(k, structuredClone(this.m.get(k))); } return out; }
  async setAlarm(t) { this.alarm = t; }
  async deleteAlarm() { this.alarm = null; }
  async deleteAll() { this.m.clear(); }
}
const runs = new Map();
const RUNS = { idFromName: (n) => n, get: (id) => { if (!runs.has(id)) { const st = new Storage(); runs.set(id, { st, obj: new W.AMVRun({ storage: st, waitUntil() {} }, env) }); } const r = runs.get(id); return { fetch: (req) => r.obj.fetch(req) }; } };
/* Every run with an alarm due, in the order they were made, until none is. */
const driveAll = async (max = 80) => { for (let n = 0; n < max; n++) { const due = [...runs.values()].filter(r => r.st.alarm != null && r.st.alarm < Date.now() + 3600000); if (!due.length) return; for (const r of due) { r.st.alarm = null; await r.obj.alarm(); } } };
const drive = async (id, max = 20) => { const r = runs.get(id); for (let i = 0; i < max && r.st.alarm != null; i++) { r.st.alarm = null; await r.obj.alarm(); } };

/* The model provider: a script of rounds, every request recorded. */
let script = [], modelCalls = [];
const sse = (content, stop) => {
  let s = 'event: message_start\ndata: ' + JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } }) + '\n\n';
  content.forEach((b, i) => {
    if (b.type === 'text') s += 'event: content_block_start\ndata: ' + JSON.stringify({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }) + '\n\n' + 'event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: b.text } }) + '\n\n';
    else s += 'event: content_block_start\ndata: ' + JSON.stringify({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } }) + '\n\n' + 'event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }) + '\n\n';
    s += 'event: content_block_stop\ndata: ' + JSON.stringify({ type: 'content_block_stop', index: i }) + '\n\n';
  });
  return s + 'event: message_delta\ndata: ' + JSON.stringify({ type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 20 } }) + '\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n';
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (/model\.example/.test(String(url))) { const body = JSON.parse(init.body); modelCalls.push(body); const step = script.shift() || { content: [{ type: 'text', text: 'Done.' }], stop: 'end_turn' }; return new Response(sse(step.content, step.stop), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); }
  return realFetch(url, init);
};

const m = new Map(), vals = new Map();
const env = {
  AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test', GLOBAL_DAILY_USD_CAP: '100000',
  AMV_COMPUTER: COMPUTER, AMV_COMPUTER_KEY: KEY, AMV_RUNS: RUNS,
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'reserve' || b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ allowed: true, value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const call = (path, body, tok, method, e) => W.default.fetch(new Request('https://api.amv.test' + path, { method: method || 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.6.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), e || env, ctx);
const j = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });
async function account(email, plan) {
  const tok = (await (await call('/auth/signup', { email, name: 'R', password: 'A-real-Passw0rd!' })).json()).token;
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}
const me = await account('me-run@example.com', 'pro');
const other = await account('other-run@example.com', 'pro');
const free = await account('free-run@example.com', 'free');
const events = async (id, after, tok) => j(await call('/v1/runs/events', { id, after: after || 0 }, tok || me));

section('Refused first');
{
  const a = await j(await call('/v1/runs', { prompt: 'x' }, free));
  const b = await j(await call('/v1/runs', { prompt: 'x', folder: '../etc' }, me));
  const c = await j(await call('/v1/runs', { prompt: 'x' }, me, 'POST', Object.assign({}, env, { AMV_RUNS: undefined })));
  ok(a.status === 402 && b.status === 400 && c.status === 503 && c.d.code === 'needs_service', 'a free plan, a folder outside the workspace and a deployment without the binding', [a.status, b.status, c.status]);
}

section('A run really runs its commands, and the next round is told what they printed');
let id;
{
  script = [{ content: [{ type: 'text', text: 'Making the file.' }, { type: 'tool_use', id: 't1', name: 'run_command', input: { command: 'mkdir -p site && echo hello-from-the-cloud > site/out.txt && cat site/out.txt' } }], stop: 'tool_use' },
            { content: [{ type: 'text', text: 'Done: site/out.txt says hello.' }], stop: 'end_turn' }];
  modelCalls = []; execCalls = 0;
  const r = await j(await call('/v1/runs', { prompt: 'Make site/out.txt say hello', folder: 'proj' }, me));
  ok(r.status === 200 && /^run_[a-f0-9]{24}$/.test(r.d.id), 'a run starts and is named', r);
  id = r.d.id;
  await drive(id);
  const box = (await machines.values().next().value).box;
  ok(existsSync(join(box, 'proj/site/out.txt')) && readFileSync(join(box, 'proj/site/out.txt'), 'utf8').trim() === 'hello-from-the-cloud', 'the command ran in the cloud workspace, in the project folder', box);
  const second = JSON.stringify(modelCalls[1] && modelCalls[1].messages || []);
  ok(modelCalls.length === 2 && /hello-from-the-cloud/.test(second) && /exit 0/.test(second), 'and the model’s next round was told what it printed', modelCalls.length);
  const e = await events(id);
  const kinds = e.d.events.map(x => x.type + (x.status ? ':' + x.status : ''));
  ok(e.d.status === 'done' && JSON.stringify(kinds) === JSON.stringify(['status:running', 'text', 'tool', 'result', 'text', 'status:done']), 'its events tell the story in order', kinds);
  ok(e.d.events.every((x, i) => x.seq === i + 1), 'numbered 1, 2, 3… with no gap', e.d.events.map(x => x.seq));
  const later = await events(id, 3);
  ok(later.d.events.map(x => x.seq).join() === '4,5,6', 'and a reader coming back after 3 gets 4, 5 and 6 - nothing twice, nothing missed', later.d.events.map(x => x.seq));
  ok(e.d.events.find(x => x.type === 'tool').input.command.startsWith('mkdir -p site'), 'the step shows the command it ran');
  ok(e.d.usage && e.d.usage.in === 20 && e.d.usage.out === 40 && e.d.usage.usd > 0 && e.d.usage.usd < 0.01, 'what it cost is counted: tokens from both rounds, and the engine cost at no less than $3 / $15 a million', e.d.usage);
}

section('Another account’s run reads like no run');
{
  const a = await events(id, 0, other);
  const b = await j(await call('/v1/runs/stop', { id }, other));
  ok(a.status === 404 && b.status === 404 && !a.d.events, 'neither its events nor Stop', [a.status, b.status]);
}

section('Stop ends it before the next round');
{
  script = Array.from({ length: 10 }, (_, k) => ({ content: [{ type: 'tool_use', id: 's' + k, name: 'run_command', input: { command: 'echo round' + k } }], stop: 'tool_use' }));
  modelCalls = [];
  const r = await j(await call('/v1/runs', { prompt: 'Keep going', folder: 'proj' }, me));
  const run = runs.get(r.d.id);
  run.st.alarm = null; await run.obj.alarm();                        // one round
  const before = modelCalls.length;
  const s = await j(await call('/v1/runs/stop', { id: r.d.id }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  ok(s.d.status === 'stopping' && e.d.status === 'stopped', 'Stop is acknowledged, and the run ends stopped', [s.d.status, e.d.status]);
  ok(modelCalls.length === before, 'no model call follows the stop', { before, after: modelCalls.length });
}

section('A step in flight when the last attempt died is not run again');
{
  script = [{ content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'proj' }, me));
  const run = runs.get(r.d.id);
  const rec = await run.st.get('run'); rec.inflight = { id: 'tz', name: 'run_command' }; await run.st.put('run', rec);
  execCalls = 0;
  await drive(r.d.id);
  const e = await events(r.d.id);
  ok(e.d.events.some(x => x.type === 'result' && /Interrupted - this step was not run again/.test(x.text)) && execCalls === 0, 'it says it was interrupted, and nothing is run twice', { exec: execCalls });
}

section('A path that climbs out is refused without touching it');
{
  script = [{ content: [{ type: 'tool_use', id: 'p1', name: 'read_file', input: { path: '../../etc/passwd' } }], stop: 'tool_use' }, { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'proj' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  const res = e.d.events.find(x => x.type === 'result');
  ok(res && !res.ok && /outside the project/.test(res.text), 'refused, and said', res);
}

section('The person\'s check is run by AMV before and after, and the verdict is the exit codes');
{
  script = [{ content: [{ type: 'tool_use', id: 'w1', name: 'write_file', input: { path: 'fixed.txt', content: 'ok' } }], stop: 'tool_use' },
            { content: [{ type: 'text', text: 'All fixed, tests pass!' }], stop: 'end_turn' }];
  modelCalls = [];
  const r = await j(await call('/v1/runs', { prompt: 'Make the check pass', folder: 'chk', check: 'test -f fixed.txt' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  const checks = e.d.events.filter(x => x.type === 'check');
  ok(checks.length === 2 && checks[0].phase === 'before' && checks[0].exit === 1 && checks[1].phase === 'after' && checks[1].exit === 0, 'run before the first round (exit 1) and after the last (exit 0), on the real workspace', checks);
  ok(e.d.verdict === 'fixed' && /The check failed before and passes now\.$/.test(e.d.events[e.d.events.length - 1].text), 'the verdict says fixed, from the exit codes', e.d.verdict);
  ok(Array.isArray(e.d.testsChanged) && e.d.testsChanged.length === 0, 'and no test file changed, so no warning', e.d.testsChanged);
  const sys0 = JSON.stringify(modelCalls[0].system);
  ok(/test -f fixed\.txt/.test(sys0) && /exited 1/.test(sys0) && /do not edit, skip or delete tests/.test(sys0), 'the model is told the check, how it failed, and not to weaken it', sys0.slice(-600));
}
{
  script = [{ content: [{ type: 'tool_use', id: 'w2', name: 'write_file', input: { path: 'broke.txt', content: 'x' } }], stop: 'tool_use' },
            { content: [{ type: 'text', text: 'Done, everything works.' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'chk2', check: 'test ! -f broke.txt' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  ok(e.d.verdict === 'broke' && /The check passed before and fails now\./.test(e.d.events[e.d.events.length - 1].text), 'a run that breaks a passing check is told so, whatever the model said', e.d.verdict);
}
{
  /* A test that fails, set up by an earlier run in the same folder. */
  script = [{ content: [{ type: 'tool_use', id: 'w3', name: 'write_file', input: { path: 'tests/check.sh', content: 'exit 1\n' } }], stop: 'tool_use' }, { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const s0 = await j(await call('/v1/runs', { prompt: 'set up', folder: 'chk4' }, me)); await drive(s0.d.id);
  /* The run "fixes" it by rewriting the test. */
  script = [{ content: [{ type: 'tool_use', id: 'w4r', name: 'read_file', input: { path: 'tests/check.sh' } }], stop: 'tool_use' },
            { content: [{ type: 'tool_use', id: 'w4', name: 'write_file', input: { path: 'tests/check.sh', content: 'exit 0\n' } }], stop: 'tool_use' },
            { content: [{ type: 'text', text: 'Fixed the bug.' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'Fix it', folder: 'chk4', check: 'sh tests/check.sh' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  const t = e.d.events.find(x => x.type === 'tests');
  ok(e.d.verdict === 'fixed' && JSON.stringify(e.d.testsChanged) === '["tests/check.sh"]', 'the exit codes say fixed - and the test file that changed is named', { v: e.d.verdict, t: e.d.testsChanged });
  ok(t && /tests\/check\.sh/.test(t.text) && /Test files changed too - read them before trusting this\./.test(e.d.events[e.d.events.length - 1].text), 'the run’s last word says to read them before trusting it', t);
}
{
  const bad = await j(await call('/v1/runs', { prompt: 'x', folder: 'chk3', check: 'npm test\nrm -rf /' }, me));
  ok(bad.status === 400 && bad.d.code === 'bad_check', 'a check of more than one line is refused before anything runs', bad);
}

section('A part handed to a helper: its own folder, only the tools named, a budget, and its report comes back');
{
  script = [
    { content: [{ type: 'tool_use', id: 'd1', name: 'delegate', input: { task: 'Write notes.txt saying hi', folder: 'docs', tools: ['write_file'], rounds: 3 } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'c1', name: 'write_file', input: { path: 'notes.txt', content: 'hi' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'Wrote notes.txt.' }], stop: 'end_turn' },
    { content: [{ type: 'text', text: 'The helper wrote the notes.' }], stop: 'end_turn' },
  ];
  modelCalls = [];
  const r = await j(await call('/v1/runs', { prompt: 'Make the docs', folder: 'del' }, me));
  await driveAll();
  const names = modelCalls.map(c => (c.tools || []).map(t => t.name).sort().join(','));
  ok(names[0].includes('delegate') && names[1] === 'keep_plan,write_file' && names[2] === 'keep_plan,write_file', 'the run is offered delegate; its helper only the one tool it was given (and its plan), and no delegate', names);
  const box = (await machines.values().next().value).box;
  ok(existsSync(join(box, 'del/docs/notes.txt')) && readFileSync(join(box, 'del/docs/notes.txt'), 'utf8') === 'hi', 'the helper worked in its sub-folder, for real', box);
  const e = await events(r.d.id);
  const dg = e.d.events.find(x => x.type === 'delegate'), back = e.d.events.find(x => x.type === 'result' && x.name === 'delegate');
  ok(dg && dg.folder === 'del/docs' && dg.rounds === 3 && JSON.stringify(dg.tools) === '["write_file"]' && /^run_[a-f0-9]{24}$/.test(dg.child), 'the hand-off is a step of its own: folder, tools, budget, and the helper run', dg);
  ok(back && back.ok && /ended done/.test(back.text) && /Wrote notes\.txt\./.test(back.text) && JSON.stringify(modelCalls[3].messages).includes('Wrote notes.txt.'), 'the helper’s report comes back as the step’s result, and the run reads it', back);
  ok(e.d.status === 'done', 'and the run then finishes', e.d.status);
  ok(e.d.usage.in === 40 && e.d.usage.out === 80, 'and its cost includes the helper’s rounds - the whole task, not just the top run', e.d.usage);
  const ce = await events(dg.child);
  ok(ce.status === 200 && ce.d.events.some(x => x.type === 'tool' && x.name === 'write_file'), 'the helper is the same person’s run: its steps can be read too', ce.status);
  ok((await events(dg.child, 0, other)).status === 404, 'and nobody else’s');
  ok(JSON.parse(m.get('runs:me-run@example.com')).some(x => x.id === dg.child), 'it is on the list erasure walks');
}
{
  script = [{ content: [{ type: 'tool_use', id: 'd2', name: 'delegate', input: { task: 'x', folder: '../../etc', tools: ['read_file'] } }], stop: 'tool_use' }, { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'del2' }, me));
  await driveAll();
  const res = (await events(r.d.id)).d.events.find(x => x.type === 'result' && x.name === 'delegate');
  ok(res && !res.ok && /outside the project/.test(res.text), 'a helper cannot be sent outside the project', res);
}
{
  script = [{ content: [{ type: 'tool_use', id: 'd3', name: 'delegate', input: { task: 'loop', tools: ['list_dir'], rounds: 2 } }], stop: 'tool_use' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'del3' }, me));
  const parent = runs.get(r.d.id); parent.st.alarm = null; await parent.obj.alarm();
  const child = (await events(r.d.id)).d.events.find(x => x.type === 'delegate').child;
  const st = await j(await call('/v1/runs/stop', { id: r.d.id }, me));
  ok(st.status === 200 && (await runs.get(child).st.get('stop')) === true, 'Stop on the run reaches its helper too', st.d);
  script = []; await driveAll();
  ok((await events(r.d.id)).d.status === 'stopped', 'and the run ends stopped');
}

section('A run keeps its own plan, and every round is told it');
{
  script = [
    { content: [{ type: 'tool_use', id: 'p1', name: 'keep_plan', input: { plan: '1. read the files\n2. fix the bug\n3. run the tests' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'p2', name: 'keep_plan', input: { plan: '1. read the files (done)\n2. fix the bug\n3. run the tests' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' },
  ];
  modelCalls = [];
  const r = await j(await call('/v1/runs', { prompt: 'Fix it', folder: 'plan' }, me));
  await drive(r.d.id);
  const sys = modelCalls.map(c => JSON.stringify(c.system));
  ok(/write your plan with keep_plan first/.test(sys[0]) && /Your plan so far[^"]*1\. read the files\\n2\. fix the bug/.test(sys[1]) && /read the files \(done\)/.test(sys[2]), 'no plan yet: it is asked for; then each round starts from the latest plan', sys.map(x => x.slice(-260)));
  ok(modelCalls.every(c => (c.tools || []).some(t => t.name === 'keep_plan')), 'the plan tool is offered every round');
  const e = await events(r.d.id);
  ok(e.d.events.filter(x => x.type === 'plan').length === 2 && /\(done\)/.test(e.d.events.filter(x => x.type === 'plan')[1].text), 'and each plan is a step the person can read', e.d.events.map(x => x.type));
}

section('Commands the person or their team said never to run are refused in the cloud too');
{
  script = [
    { content: [{ type: 'tool_use', id: 'n1', name: 'run_command', input: { command: 'echo ok && git -C . push origin main' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'n2', name: 'run_command', input: { command: 'bash -c "npm publish"' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'n3', name: 'run_command', input: { command: 'echo fine > ok.txt' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'done' }], stop: 'end_turn' },
  ];
  /* A team whose owner blocked npm publish for everyone. */
  m.set('userteam:me-run@example.com', 'team_nr'); await W.DB.put(env, 'team', 'team_nr', { id: 'team_nr', members: [{ email: 'me-run@example.com', role: 'member' }], policy: { agentRules: { block: ['npm publish'] } } });
  execCalls = 0;
  const r = await j(await call('/v1/runs', { prompt: 'ship it', folder: 'nr', never: ['git push', '', 'GIT PUSH'] }, me));
  await drive(r.d.id);
  const res = (await events(r.d.id)).d.events.filter(x => x.type === 'result');
  ok(/Refused: the person told AMV never to run "git push"/.test(res[0].text) && !res[0].ok, 'their own rule holds, read the way the page reads it (git -C . push is git push)', res[0]);
  ok(/Refused: the person’s team told AMV never to run "npm publish"/.test(res[1].text), 'the team’s rule holds too, read from the team on the server - the run never carried it', res[1]);
  ok(res[2].ok && execCalls === 2, 'other commands still run; the refused ones never reached the machine (the one exec was making the folder)', { exec: execCalls, res: res[2] });
  const box = (await machines.values().next().value).box;
  ok(existsSync(join(box, 'nr/ok.txt')), 'and the allowed one really ran');
  m.delete('userteam:me-run@example.com');
}
{
  /* The team's rules cannot be read: nothing runs, and it says why. */
  script = [{ content: [{ type: 'tool_use', id: 'n4', name: 'run_command', input: { command: 'echo hi' } }], stop: 'tool_use' }, { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const realGet = env.AMV_KV.get;
  env.AMV_KV.get = async (k) => { if (String(k).startsWith('userteam:')) throw new Error('kv down'); return realGet(k); };
  execCalls = 0;
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'nr2' }, me));
  await drive(r.d.id);
  env.AMV_KV.get = realGet;
  const res = (await events(r.d.id)).d.events.find(x => x.type === 'result');
  ok(res && !res.ok && /could not read the team’s rules/.test(res.text) && execCalls === 0, 'unreadable rules are not "no rules": nothing ran, and it says why', { res, exec: execCalls });
}

section('A program that is not installed is said to be missing, not guessed at (research T007)');
{
  /* A real bridge runs a program that does not exist, through its real shell. */
  script = [
    { content: [{ type: 'tool_use', id: 'mp1', name: 'run_command', input: { command: 'amv-no-such-program-xyz --version' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'mp2', name: 'run_command', input: { command: 'ls no-such-file-here' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'done' }], stop: 'end_turn' },
  ];
  const r = await j(await call('/v1/runs', { prompt: 'check the version', folder: 'mp' }, me));
  await drive(r.d.id);
  const res = (await events(r.d.id)).d.events.filter(x => x.type === 'result');
  ok(res[0] && !res[0].ok && /^NOT INSTALLED: amv-no-such-program-xyz is not on this computer, so this command did not run/.test(res[0].text) && /exit 127/.test(res[0].text), 'the missing program is named first, with its real exit code', res[0] && res[0].text.slice(0, 200));
  ok(res[1] && !res[1].ok && !/NOT INSTALLED/.test(res[1].text), 'a program that IS there and fails (ls on a missing file) is not called missing', res[1] && res[1].text.slice(0, 160));
}

section('A write never lands on a file the run did not see');
{
  script = [
    { content: [{ type: 'tool_use', id: 'v1', name: 'write_file', input: { path: 'a.txt', content: 'one' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'v2', name: 'write_file', input: { path: 'a.txt', content: 'two' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'v3', name: 'run_command', input: { command: 'echo changed > a.txt' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'v4', name: 'write_file', input: { path: 'a.txt', content: 'three' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'v5', name: 'read_file', input: { path: 'a.txt' } }], stop: 'tool_use' },
    { content: [{ type: 'tool_use', id: 'v6', name: 'write_file', input: { path: 'a.txt', content: 'four' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' },
  ];
  /* b.txt exists before the run and is never read by it. */
  const box = (await machines.values().next().value).box;
  mkdirSync(join(box, 'ver'), { recursive: true }); writeFileSync(join(box, 'ver/b.txt'), 'theirs');
  script.splice(6, 0, { content: [{ type: 'tool_use', id: 'v7', name: 'write_file', input: { path: 'b.txt', content: 'mine' } }], stop: 'tool_use' });
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'ver' }, me));
  await drive(r.d.id);
  const res = (await events(r.d.id)).d.events.filter(x => x.type === 'result').map(x => [x.ok, x.text.slice(0, 70)]);
  ok(res[0][0] && res[1][0], 'a new file is written, and its own write counts as seen, so it can be written again', res.slice(0, 2));
  ok(!res[3][0] && /changed since this run read it/.test(res[3][1]), 'once a command changed it, a write from the old view is refused', res[3]);
  ok(res[5][0] && readFileSync(join(box, 'ver/a.txt'), 'utf8') === 'four', 'after reading it again the write goes through', res[5]);
  ok(!res[6][0] && /already exists and this run has not read it/.test(res[6][1]) && readFileSync(join(box, 'ver/b.txt'), 'utf8') === 'theirs', 'an existing file it never read is not overwritten blind', res[6]);
}

section('The file ranges a report cites are looked up');
{
  script = [
    { content: [{ type: 'tool_use', id: 'r1', name: 'write_file', input: { path: 'src/app.js', content: 'a\nb\nc\nd\ne\n' } }], stop: 'tool_use' },
    { content: [{ type: 'text', text: 'Found it: the bug is at src/app.js:2-4, and see also src/app.js:5. The config is in config/db.yml:12 and the helper in (src/util.js:3).' }], stop: 'end_turn' },
  ];
  const r = await j(await call('/v1/runs', { prompt: 'audit', folder: 'aud' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id), last = e.d.events[e.d.events.length - 1];
  ok(e.d.cites && e.d.cites.total === 4 && JSON.stringify(e.d.cites.bad) === '["config/db.yml:12","src/util.js:3"]', 'the ranges that exist pass; the made-up file and the missing one are named', e.d.cites);
  ok(/^Done\. Of 4 file ranges its report cites, 2 are not in the files: config\/db\.yml:12, src\/util\.js:3\.$/.test(last.text), 'and the run’s last word says so', last.text);
}
{
  script = [{ content: [{ type: 'tool_use', id: 'r2', name: 'write_file', input: { path: 'x.txt', content: '1\n2\n3' } }], stop: 'tool_use' },
            { content: [{ type: 'text', text: 'See x.txt:1-3 only. Line x.txt:4 does not exist.' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'x', folder: 'aud2' }, me));
  await drive(r.d.id);
  const e = await events(r.d.id);
  ok(JSON.stringify(e.d.cites.bad) === '["x.txt:4"]', 'a range past the end of a real file is not in it', e.d.cites);
}

section('A run deletes itself 30 days after it ends');
{
  script = [{ content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'short', folder: 'keep' }, me));
  const run = runs.get(r.d.id);
  for (let k = 0; k < 10 && !(await run.st.get('run')).ended; k++) { run.st.alarm = null; await run.obj.alarm(); }
  const due = run.st.alarm;
  ok(due && due > Date.now() + 29 * 86400000 && due < Date.now() + 31 * 86400000, 'when it ends, it sets itself to be deleted in 30 days', due);
  const rec = await run.st.get('run'); rec.ended = Date.now() - 31 * 86400000; await run.st.put('run', rec);
  await run.obj.alarm();
  ok(run.st.m.size === 0, 'and then everything it held is gone', run.st.m.size);
}

section('Deleting the account erases its runs');
{
  const gone = await account('gone-run@example.com', 'pro');
  script = [{ content: [{ type: 'text', text: 'ok' }], stop: 'end_turn' }];
  const r = await j(await call('/v1/runs', { prompt: 'My private job description', folder: 'p' }, gone));
  await drive(r.d.id);
  ok(runs.get(r.d.id).st.m.size > 0 && m.has('runs:gone-run@example.com'), 'a run and its list exist', runs.get(r.d.id).st.m.size);
  /* More runs than any display limit (LESSONS 695): every one must go. */
  const extra = [];
  for (let k = 0; k < 24; k++) { const r2 = await j(await call('/v1/runs', { prompt: 'job ' + k, folder: 'p' + k }, gone)); if (r2.d.id) extra.push(r2.d.id); else { vals.clear(); k--; } }
  ok(extra.length === 24 && JSON.parse(m.get('runs:gone-run@example.com')).length === 25, '25 runs, all on the list erasure walks', JSON.parse(m.get('runs:gone-run@example.com')).length);
  const del = await j(await call('/auth/delete', { confirmEmail: 'gone-run@example.com', password: 'A-real-Passw0rd!' }, gone));
  /* This suite stands in for the cloud computer and the counters only as far
     as runs need them, so erasure reports those two parts; runs must not be
     among what it could not delete. */
  ok(del.status === 200 || (del.status === 500 && !/cloud runs/.test(String(del.d.error))), 'the account is deleted, and runs are not among anything left behind', [del.status, del.d.error]);
  const left = [...runs.get(r.d.id).st.m.values()].map(v => JSON.stringify(v)).join(' ');
  ok(runs.get(r.d.id).st.m.size === 0 && !/private job/.test(left) && runs.get(r.d.id).st.alarm == null, 'the run’s prompt, messages and steps are gone, and nothing will wake it', runs.get(r.d.id).st.m.size);
  ok(!m.has('runs:gone-run@example.com'), 'and so is the list of runs', true);
  ok(extra.every(id => runs.get(id).st.m.size === 0), 'and all 24 others are erased too - none fell off the end of a list', extra.filter(id => runs.get(id).st.m.size).length);
  ok(runs.get(runs.keys().next().value).st.m.size > 0, 'another account’s runs are untouched');
}

await report('a-run-keeps-going-without-the-tab');
done();

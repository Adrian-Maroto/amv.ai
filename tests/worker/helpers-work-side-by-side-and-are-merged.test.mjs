/* HELPERS WORK SIDE BY SIDE, EACH IN ITS OWN COPY, AND ARE MERGED (research
   F020 "parallel agent teams", F050 "parallel worktrees"; release case T046:
   "two agents edit the same file - merge worktrees - conflict detected and
   the integrated tests rerun").

   Driven through the Worker's routes and the run object's own alarms,
   against a REAL cloud bridge and REAL git in a temporary folder, with only
   the model provider stood in:
     · three helpers start together, each in its own git worktree - a copy
       that holds the project as it stands, uncommitted and new files too;
     · when all are back their changes are applied in turn: two edits to
       different lines of one file both land; an edit to the same line as an
       earlier part is detected, NOT applied, named, and its patch kept;
     · the person's check runs again on the result;
     · the copies are removed afterwards; nothing a helper did is lost;
     · a folder that is not a git repository hands nothing over;
     · Stop reaches every helper. */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { spawn, execSync } from 'child_process';
import { createServer } from 'net';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'parts.harness.mjs');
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
let script = [], modelCalls = []; const byPrompt = new Map();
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
  if (/model\.example/.test(String(url))) { const body = JSON.parse(init.body); modelCalls.push(body);
    const first = String((body.messages[0] || {}).content || ''); const q = byPrompt.get(first) || script;
    const step = q.shift() || { content: [{ type: 'text', text: 'Done.' }], stop: 'end_turn' }; return new Response(sse(step.content, step.stop), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); }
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
const me = await account('me-parts@example.com', 'pro');
const events = async (id, after, tok) => j(await call('/v1/runs/events', { id, after: after || 0 }, tok || me));

const say = (text) => ({ content: [{ type: 'text', text }], stop: 'end_turn' });
const cmd = (id, command) => ({ content: [{ type: 'tool_use', id, name: 'run_command', input: { command } }], stop: 'tool_use' });
const runOnce = async (prompt, folder, steps, extra) => {
  byPrompt.set(prompt, steps.slice());
  const r = await j(await call('/v1/runs', Object.assign({ prompt, folder }, extra || {}), me));
  return r.d.id;
};

section('Setting up: a real git repository in the cloud workspace');
let box;
{
  const id = await runOnce('Set up the project', 'proj', [cmd('s1', "git init -q && git config user.email t@example.com && git config user.name T && printf 'a\\nb\\nc\\nd\\ne\\nf\\ng\\nh\\n' > shared.txt && echo one > one.txt && git add -A && git commit -qm init && echo one-changed > one.txt && echo untracked-notes > notes.txt"), say('Set up.')]);
  await driveAll();
  box = (await machines.values().next().value).box;
  ok(existsSync(join(box, 'proj/.git')) && readFileSync(join(box, 'proj/one.txt'), 'utf8').trim() === 'one-changed', 'a repository with a commit, one uncommitted change and one file git has never seen', box);
}

section('Three helpers start together, each in its own copy');
let parent, tag, kids;
{
  const P = ['Part one: make line 1 of shared.txt say A, and copy one.txt to p1.txt', 'Part two: make line 8 of shared.txt say H, and copy notes.txt to p2.txt', 'Part three: make line 1 of shared.txt say Z'];
  byPrompt.set(P[0], [cmd('c1', "sed -i '1s/.*/A/' shared.txt && cp one.txt p1.txt"), say('Part one done.')]);
  byPrompt.set(P[1], [cmd('c2', "sed -i '8s/.*/H/' shared.txt && cp notes.txt p2.txt"), say('Part two done.')]);
  byPrompt.set(P[2], [cmd('c3', "sed -i '1s/.*/Z/' shared.txt"), say('Part three done.')]);
  modelCalls = [];
  parent = await runOnce('Do the three parts', 'proj', [
    { content: [{ type: 'tool_use', id: 'dp', name: 'delegate_parallel', input: { parts: P.map(task => ({ task, tools: ['run_command'], rounds: 3 })) } }], stop: 'tool_use' },
    say('All three parts are back.')], { check: "grep -qx A shared.txt && grep -qx H shared.txt" });
  /* One round of the parent only: the helpers exist but none has run yet. */
  const pr = runs.get(parent); for (let i = 0; i < 3 && pr.st.alarm != null; i++) { pr.st.alarm = null; await pr.obj.alarm(); if ((await pr.st.get('run')).waitParts) break; }
  const st = await pr.st.get('run');
  tag = st.waitParts && st.waitParts.tag;
  kids = st.waitParts ? st.waitParts.ids : [];
  ok(kids.length === 3 && kids.every(Boolean), 'three helper runs are started at once', kids);
  const offered = modelCalls[0].tools.map(t => t.name);
  ok(offered.includes('delegate_parallel'), 'the run is offered delegate_parallel', offered);
  const copies = [1, 2, 3].map(k => join(box, '.amv-parts', tag, String(k)));
  ok(copies.every(d => existsSync(join(d, 'shared.txt'))), 'each in a copy of its own, outside the project folder', copies);
  ok(copies.every(d => readFileSync(join(d, 'one.txt'), 'utf8').trim() === 'one-changed' && readFileSync(join(d, 'notes.txt'), 'utf8').trim() === 'untracked-notes'), 'each copy holds the project as it stands: the uncommitted change and the file git never saw');
  const wt = execSync('git worktree list', { cwd: join(box, 'proj') }).toString().trim().split('\n');
  ok(wt.length === 4, 'the copies are git worktrees of the project', wt);
  const kidInfo = await Promise.all(kids.map(async id => { const r = runs.get(id); return (await r.st.get('run')); }));
  ok(kidInfo.every((k, i) => k.folder === '.amv-parts/' + tag + '/' + (i + 1) && k.parent === parent && JSON.stringify(k.tools) === '["run_command"]'), 'each helper works in its copy, with only the tools it was given', kidInfo.map(k => k.folder));
  const start = (await events(parent)).d.events.find(e => e.type === 'parallel' && e.phase === 'start');
  ok(start && start.parts.length === 3, 'the start is an event the page draws', start);
}

section('When all are back: applied in turn, the collision detected and kept, the check run again');
{
  await driveAll(200);
  const shared = readFileSync(join(box, 'proj/shared.txt'), 'utf8').split('\n');
  ok(shared[0] === 'A' && shared[7] === 'H', 'two helpers changed different lines of one file, and both changes landed', shared);
  ok(!shared.includes('Z'), 'the third changed the same line as the first, and was not applied over it', shared);
  ok(readFileSync(join(box, 'proj/p1.txt'), 'utf8').trim() === 'one-changed' && readFileSync(join(box, 'proj/p2.txt'), 'utf8').trim() === 'untracked-notes', 'new files from each applied part are in the project');
  const e = (await events(parent)).d;
  const end = e.events.find(x => x.type === 'parallel' && x.phase === 'end');
  const st = end ? end.parts.map(p => p.k + ':' + p.state) : [];
  ok(JSON.stringify(st) === '["1:applied","2:applied","3:collides"]', 'parts one and two applied, part three collides', st);
  ok(end && end.parts[2].at.includes('shared.txt'), 'the collision names the file', end && end.parts[2]);
  const kept = join(box, '.amv-parts', tag, '3.patch');
  ok(existsSync(kept) && /^\+Z$/m.test(readFileSync(kept, 'utf8')), 'the collided part’s work is kept as a patch, not lost', kept);
  const told = JSON.stringify(modelCalls.find(c => /COLLIDE/.test(JSON.stringify(c.messages))) || '');
  ok(/COLLIDE with an earlier part in shared\.txt/.test(told) && /3\.patch/.test(told), 'the run is told in plain words which part collided, where, and where its patch is', told.slice(0, 200));
  const merged = e.events.find(x => x.type === 'check' && x.phase === 'merged');
  ok(merged && merged.exit === 0, 'the check ran again on the applied result, and passed', merged);
  ok(/The check after applying them: exit 0/.test(told), 'and the run is told what it said');
  const wt = execSync('git worktree list', { cwd: join(box, 'proj') }).toString().trim().split('\n');
  ok(wt.length === 1 && !existsSync(join(box, '.amv-parts', tag, '1')) && readdirSync(join(box, '.amv-parts', tag)).join() === '3.patch', 'the copies are removed; only the kept patch remains', [wt, readdirSync(join(box, '.amv-parts', tag))]);
  ok(e.status === 'done', 'and the run carries on to its end', e.status);
}

section('A folder that is not a git repository hands nothing over');
{
  const before = runs.size;
  const id = await runOnce('Parts in a plain folder', 'plain', [cmd('m', 'echo x > a.txt'),
    { content: [{ type: 'tool_use', id: 'dq', name: 'delegate_parallel', input: { parts: [{ task: 'one', tools: ['list_dir'] }, { task: 'two', tools: ['list_dir'] }] } }], stop: 'tool_use' }, say('ok')]);
  await driveAll();
  const res = (await events(id)).d.events.find(x => x.type === 'result' && x.name === 'delegate_parallel');
  ok(res && res.ok === false && /Nothing was handed over: the project folder is not a git repository/.test(res.text), 'it says why, and nothing was started', res && res.text);
  ok(runs.size === before + 1, 'no helper run exists', runs.size - before);
  const one = await runOnce('Only one part', 'proj', [{ content: [{ type: 'tool_use', id: 'dr', name: 'delegate_parallel', input: { parts: [{ task: 'alone', tools: ['list_dir'] }] } }], stop: 'tool_use' }, say('ok')]);
  await driveAll();
  const r1 = (await events(one)).d.events.find(x => x.type === 'result' && x.name === 'delegate_parallel');
  ok(r1 && /takes 2 or 3 parts/.test(r1.text), 'one part is refused: that is what delegate is for', r1 && r1.text);
}

section('Stop reaches every helper');
{
  const P = ['Slow one', 'Slow two'];
  P.forEach(p => byPrompt.set(p, [cmd('x', 'true'), say('fine')]));
  const id = await runOnce('Two slow parts', 'proj', [{ content: [{ type: 'tool_use', id: 'ds', name: 'delegate_parallel', input: { parts: P.map(task => ({ task, tools: ['run_command'] })) } }], stop: 'tool_use' }, say('ok')]);
  const pr = runs.get(id); for (let i = 0; i < 3 && pr.st.alarm != null; i++) { pr.st.alarm = null; await pr.obj.alarm(); if ((await pr.st.get('run')).waitParts) break; }
  const ids = (await pr.st.get('run')).waitParts.ids;
  const s = await j(await call('/v1/runs/stop', { id }, me));
  const kidSt = await Promise.all(ids.map(async k => (await runs.get(k).st.get('run')).status));
  ok(s.status === 200 && kidSt.every(x => x === 'stopping' || x === 'stopped'), 'both helpers are told to stop with it', kidSt);
  await driveAll(200);
  const fin = (await events(id)).d;
  ok(fin.status === 'stopped' || fin.status === 'done', 'the run ends', fin.status);
}

if (report('helpers-work-side-by-side-and-are-merged') > 0) process.exitCode = 1;
done();

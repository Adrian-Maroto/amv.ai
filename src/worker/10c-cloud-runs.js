/* ══ A CLOUD RUN: AN AGENT TURN THAT KEEPS GOING WITHOUT THE TAB ══════════

   POST /v1/runs         { prompt, folder?, check?, model? } -> { id }
   POST /v1/runs/events {id, after: N}                -> events after N, in order
   POST /v1/runs/stop    { id }                       -> stopping

   Research register F002, F006, F007, F017 (Dec 12): a build turn on the
   page lived in the tab, so closing it ended the work. A cloud run is the
   same loop - a model round, then the tools it asked for - driven by a
   Durable Object of its own (AMVRun) on AMV's servers, against the person's
   cloud workspace, so it goes on with the laptop shut.

     · STATE IS THE OBJECT'S STORAGE. The run record, each message and each
       event are separate keys; an event and the counter it takes its number
       from are written together, so the log is gap-free and ordered, and a
       client that reconnects asks for what is after the last number it saw.
     · ONE ROUND PER ALARM. A round is one model call - through aiProxy as
       the owner, so it is metered, limited and refused exactly as chat is -
       then the tools that round asked for, on the person's own cloud machine
       (_computerCall), billed as awake time against the plan's minutes.
     · STOP IS A KEY OF ITS OWN. A request can arrive while a round waits on
       the model; the round never writes the stop key, only reads it before
       the model and before every tool, so a stop is never overwritten.
     · NOTHING IS DONE TWICE. A tool is marked in flight before it runs; an
       alarm that finds one still marked (the last attempt died part-way)
       does not run it again - its result says it was interrupted and may or
       may not have finished. A model call that failed is retried only when
       AMV's own answer says the condition passes (a full window, a busy
       engine); its charge is aiProxy's, which settles what really ran.
     · BOUNDED: rounds, events, each result, each message, the run's age.

   Nothing runs until the owner binds AMV_RUNS (wrangler.toml); until then the
   route says the feature is not switched on. */
const RUN_MAX_ROUNDS = 40;
const RUN_EVENTS_MAX = 3000;
const RUN_RESULT_MAX = 12000;
const RUN_TEXT_MAX = 8000;
const RUN_PROMPT_MAX = 20000;
const RUN_TEST_MAX = 500;
const RUN_TEST_PRINTS = "find . -type f \\( -path '*/test/*' -o -path '*/tests/*' -o -path '*/__tests__/*' -o -name '*.test.*' -o -name '*.spec.*' -o -name '*_test.*' -o -name 'test_*' \\) -not -path './node_modules/*' -not -path '*/node_modules/*' -not -path './.git/*' -print0 | sort -z | head -z -n 500 | xargs -0 -r sha256sum";
const RUN_KEEP_RECENT = 6;
/* Every run of the last 30 days at the daily cap (100), so erasure can
   always find each one; a run deletes itself RUN_KEEP_DAYS after it ends. */
const RUN_LIST_MAX = 3100;
const RUN_KEEP_DAYS = 30;
const RUN_CHILD_MAX_ROUNDS = 15;
const RUN_CHILDREN_MAX = 5;
const RUN_WAIT_CODES = new Set(['quota_window', 'quota_top_week', 'quota_apex_week', 'busy', 'overloaded', 'rate_limited']);
const RUN_TOOLS = [
  { name: 'run_command', description: 'Run a shell command in the cloud workspace, in the project folder, and get back stdout, stderr and the exit code. Use it to install, build, test and inspect. Prefer the smallest command that answers the question.',
    input_schema: { type: 'object', properties: { command: { type: 'string' }, cwd: { type: 'string', description: 'Folder inside the project. Defaults to the project folder.' }, timeout: { type: 'number', description: 'Milliseconds, at most 120000.' } }, required: ['command'] } },
  { name: 'read_file', description: 'Read a file in the project folder. Read before editing.',
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'write_file', description: 'Write the WHOLE file in the project folder, creating folders as needed.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
  { name: 'list_dir', description: 'List a folder of the project.',
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: [] } },
];
/* HANDING PART OF THE WORK TO A HELPER (Dec 12, research F016). Offered to
   a top-level run only: the helper gets a sub-folder, only the tools named,
   and a round budget, and cannot delegate in turn. */
const RUN_DELEGATE = { name: 'delegate', description: 'Hand one separable part of the work to a helper run and wait for its report. Confine it to a sub-folder, give it only the tools it needs and a round budget; it cannot delegate further. Use it alone, in a message of its own.',
  input_schema: { type: 'object', properties: { task: { type: 'string' }, folder: { type: 'string', description: 'Sub-folder of the project. Defaults to the project folder.' },
    tools: { type: 'array', items: { type: 'string', enum: ['run_command', 'read_file', 'write_file', 'list_dir'] } }, rounds: { type: 'number', description: 'At most 15.' } }, required: ['task', 'tools'] } };
/* HELPERS SIDE BY SIDE (Dec 14, research F020, F050, T046). Two or three
   parts at once, each in its own git worktree of the project - a separate
   copy, so one cannot overwrite another while they work. When all are back,
   each part's changes are applied to the project in turn; a part whose
   changes collide with what was applied before it is NOT applied, its patch
   is kept and the files are named, and the person's check runs again on the
   result. Nothing a helper did is thrown away. Files are removed with a plain
   `rm --` on names that exist: the bridge refuses a forced or recursive
   delete, and these commands do not need one. */
const RUN_PARTS_MAX = 3;
const RUN_PARALLEL_TOOLS = [{ name: 'delegate_parallel', description: 'Hand 2 or 3 separable parts to helpers that work AT THE SAME TIME, each in its own copy of the project (a git worktree; the project folder must be the top of a git repository). Files git ignores, such as installed packages, are not in the copies. When all are back, each part\u2019s changes are applied to the project in turn; a part that collides with an earlier one is not applied - you are told which files, and its patch is kept. The check runs again afterwards. Use it alone, in a message of its own.',
  input_schema: { type: 'object', properties: { parts: { type: 'array', minItems: 2, maxItems: RUN_PARTS_MAX, items: { type: 'object', properties: { task: { type: 'string' },
    tools: { type: 'array', items: { type: 'string', enum: ['run_command', 'read_file', 'write_file', 'list_dir'] } }, rounds: { type: 'number', description: 'At most 15.' } }, required: ['task', 'tools'] } } }, required: ['parts'] } }];
const RUN_PARALLEL = RUN_PARALLEL_TOOLS[0];
const _runQ = (v) => "'" + String(v).replace(/'/g, "'\\''") + "'";
/* THE RUN'S OWN PLAN (Dec 12, research F012). Older tool output is
   shortened as a run grows; the plan is kept whole and put back into every
   round, so a long run picks up where its plan says. */
const RUN_PLAN_MAX = 4000;
const RUN_OWN_TOOLS = [
  { name: 'keep_plan', description: 'Write or update your plan for this run: the steps, which are done, and what is next. It is kept and shown to you at the start of every round, even after older output is shortened. Replace it whole each time.',
  input_schema: { type: 'object', properties: { plan: { type: 'string' } }, required: ['plan'] } },
];
const RUN_PLAN = RUN_OWN_TOOLS[0];
const _runToolsFor = (run) => (Array.isArray(run.tools) ? RUN_TOOLS.filter(t => run.tools.indexOf(t.name) >= 0) : RUN_TOOLS.concat([RUN_DELEGATE, RUN_PARALLEL])).concat([RUN_PLAN]);
const _runMax = (run) => run.maxRounds || RUN_MAX_ROUNDS;
const _runPad = (n) => String(n).padStart(9, '0');
const _runUsage = (run) => ({ in: run.tokIn || 0, out: run.tokOut || 0, usd: Math.round((run.usd || 0) * 10000) / 10000 });
/* A path inside the run's folder, or null: no climbing, no absolute paths. */
function _runPath(folder, p){
  const parts = String(p == null ? '' : p).replace(/\\/g, '/').split('/').filter(x => x && x !== '.');
  if (parts.some(x => x === '..' || /[\u0000-\u001f]/.test(x))) return null;
  return [folder].concat(parts).join('/');
}
function _runFolder(v){
  const parts = String(v == null || v === '' ? 'workspace' : v).replace(/\\/g, '/').split('/').filter(x => x && x !== '.');
  if (!parts.length || parts.some(x => x === '..' || !/^[A-Za-z0-9._-]{1,80}$/.test(x)) || parts.length > 6) return null;
  return parts.join('/');
}
/* COMMANDS THE PERSON - OR THEIR TEAM - SAID NEVER TO RUN (Dec 12, research
   F019). The same rules and the same reading of a command as the page's
   never-run list (neverRunHit in 36-bridge.js), applied here because a cloud
   run's commands never pass through the page. The person's own list travels
   with the run; the team's is read from the team's policy on the server each
   time, so a member cannot leave it behind. */
const RUN_NEVER_MAX = 50, RUN_NEVER_RULE_MAX = 120;
function _runNeverClean(v){
  const out = [];
  for (const line of (Array.isArray(v) ? v : String(v || '').split(/\r?\n/))) {
    const rule = String(line || '').replace(/\s+/g, ' ').trim().slice(0, RUN_NEVER_RULE_MAX);
    if (rule && !out.some(r => r.toLowerCase() === rule.toLowerCase())) out.push(rule);
    if (out.length >= RUN_NEVER_MAX) break;
  }
  return out;
}
const _runNrWord = (w) => String(w).toLowerCase().replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat)$/, '');
function _runNeverMatch(command, rules){
  if (!rules || !rules.length) return '';
  const pieces = String(command || '').replace(/\\\r?\n/g, ' ').split(/\$\(|[;&|\n(){}`]/);
  for (const piece of pieces) {
    const words = piece.replace(/["']/g, ' ').split(/\s+/).filter(Boolean).map(_runNrWord);
    for (const rule of rules) {
      const want = rule.split(' ').map(_runNrWord);
      for (let i = 0; i < words.length; i++) {
        if (words[i] !== want[0]) continue;
        let j = 1;
        for (let k = i + 1; k < words.length && j < want.length; k++) if (words[k] === want[j]) j++;
        if (j === want.length) return rule;
      }
    }
  }
  return '';
}
async function _runTeamNever(env, email){
  try { const t = await _teamOf(env, email); const b = t && t.policy && t.policy.agentRules && t.policy.agentRules.block; return _runNeverClean(Array.isArray(b) ? b : []); }
  catch (e) { return null; }
}
/* The check command: one line, short, printable. Null when it is not. */
function _runCheck(v){
  const c = String(v == null ? '' : v).trim();
  if (!c || c.length > 500 || /[\u0000-\u001f\u007f]/.test(c)) return null;
  return c;
}
function _runSystem(folder, run){
  const ck = run && run.check ? 'The person gave a check for this work: `' + run.check + '`, run in the project folder. AMV runs it itself before you start and again after you finish, and reports what changed; ' +
    (run.before ? 'before you started it exited ' + run.before.exit + (run.before.out ? ', printing:\n' + run.before.out + '\n' : '. ') : '') +
    'Make it pass without weakening it - do not edit, skip or delete tests to get there - and run it yourself before you finish. ' : '';
  const pl = run && run.plan ? 'Your plan so far (from keep_plan; update it as you go):\n' + run.plan + '\n\n' : 'For anything longer than a few steps, write your plan with keep_plan first and update it as you go. ';
  return 'You are AMV, working on the person\'s project in their cloud workspace, in the folder "' + folder + '". ' + ck + pl +
    'Do the task with the tools: read before you change anything, run what proves the change works, and keep going until it is done or you are stuck. ' +
    'You are running without the person watching; never ask for passwords or keys, and never try to reach outside the project folder. ' +
    'Finish with a short account of what you changed and what you checked, and say plainly anything you could not do.';
}

export class AMVRun {
  constructor(state, env){ this.state = state; this.env = env; }
  get st(){ return this.state.storage; }
  /* Read, change, write - no network wait in between, so nothing interleaves. */
  async _mut(fn){ const run = await this.st.get('run'); if (!run) return null; fn(run); await this.st.put('run', run); return run; }
  async _ev(e){
    const run = await this.st.get('run'); if (!run) return;
    if (run.seq >= RUN_EVENTS_MAX) return;
    run.seq += 1;
    const ev = Object.assign({ seq: run.seq, t: Date.now() }, e);
    await this.st.put({ run, ['e:' + _runPad(run.seq)]: ev });
  }
  async _msg(m){ const run = await this._mut(r => { r.msgs = (r.msgs || 0) + 1; }); await this.st.put('m:' + _runPad(run.msgs), m); }
  async _messages(){
    const all = [...(await this.st.list({ prefix: 'm:' })).values()];
    /* Earlier tool results are summarised once the run is long, so the
       request stays within what one call can carry. */
    const keepFrom = Math.max(0, all.length - RUN_KEEP_RECENT * 2);
    return all.map((m, i) => i >= keepFrom || m.role !== 'user' || !Array.isArray(m.content) ? m
      : { role: 'user', content: m.content.map(b => b && b.type === 'tool_result' ? Object.assign({}, b, { content: String(b.content || '').slice(0, 400) + (String(b.content || '').length > 400 ? '\n[earlier output shortened]' : '') }) : b) });
  }
  async _end(status, text){
    const run = await this._mut(r => { r.status = status; r.ended = Date.now(); });
    await this._ev({ type: 'status', status, text });
    /* One line per finished run - outcome and cost, no content - so cost per
       successful task can be read from the audit log. */
    try { audit(this.env, 'run_ended', { by: run.owner, run: run.id, status, verdict: run.verdict || null, rounds: run.round || 0, usd: Math.round((run.usd || 0) * 10000) / 10000, helper: !!run.parent }); } catch (e) { /* the audit log is best-effort here; the run itself has ended */ }
    await this.st.setAlarm(Date.now() + RUN_KEEP_DAYS * 86400000);
  }
  /* THE PERSON'S CHECK, RUN BY AMV (Dec 12, research F029, F031, F103). Not
     the model's account of whether it worked: the command the person named,
     run here before the first round and after the last, its exit codes
     compared. A check that could not be run says so - it is never "passed". */
  async _check(phase){
    const env = this.env, run = await this.st.get('run');
    let out = null;
    try {
      const stub = await _computerStub(env, run.owner);
      await _runEnsure(env, stub, run.folder);
      await _computerBillAwake(env, run.owner, Date.now());
      const r = await _computerCall(env, stub, '/amv-bridge/exec', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: run.check, cwd: run.folder, timeout: 120000 }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.exitCode === 'number') out = { exit: d.exitCode, out: (String(d.stdout || '') + (d.stderr ? '\n' + String(d.stderr) : '')).slice(-1500) };
    } catch (e) { out = null; }
    const rec = out ? { exit: out.exit, out: out.out, at: Date.now() } : { exit: null, out: '', at: Date.now() };
    if (phase === 'before') rec.tests = await this._testPrints();
    await this._mut(r => { r[phase] = rec; });
    await this._ev({ type: 'check', phase, command: run.check.slice(0, 300), exit: rec.exit, ok: rec.exit === 0,
      text: rec.exit === null ? 'The check could not be run.' : ('exit ' + rec.exit + '\n' + rec.out).slice(0, 2000) });
    return rec;
  }
  async _delegate(run, t, n){
    const env = this.env, i = t.input || {};
    if (n > 1) return { text: 'Use delegate alone, in a message of its own; nothing was handed over.' };
    const task = String(i.task || '').trim().slice(0, RUN_PROMPT_MAX);
    const tools = Array.isArray(i.tools) ? [...new Set(i.tools.map(String))].filter(x => RUN_TOOLS.some(r => r.name === x)) : [];
    const sub = _runPath(run.folder, i.folder || '');
    const folder = sub && _runFolder(sub);
    if (!task || !tools.length) return { text: 'A helper needs a task and at least one of the tools run_command, read_file, write_file, list_dir.' };
    if (!folder) return { text: 'That folder is outside the project.' };
    if ((run.children || 0) >= RUN_CHILDREN_MAX) return { text: 'This run has already handed off ' + RUN_CHILDREN_MAX + ' parts; do the rest here.' };
    const rounds = Math.max(1, Math.min(RUN_CHILD_MAX_ROUNDS, Math.floor(+i.rounds) || 5));
    const id = 'run_' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
    const r = await env.AMV_RUNS.get(env.AMV_RUNS.idFromName(id)).fetch(new Request('https://run/init', { method: 'POST',
      body: JSON.stringify({ id, owner: run.owner, prompt: task, folder, model: run.model, tools, maxRounds: rounds, parent: run.id, never: run.never || [] }) }));
    if (!r.ok) return { text: 'The helper could not be started; nothing was handed over.' };
    const list = JSON.parse(await env.AMV_KV.get('runs:' + run.owner) || '[]');
    await env.AMV_KV.put('runs:' + run.owner, JSON.stringify([{ id, at: Date.now(), folder, parent: run.id }].concat(list).slice(0, RUN_LIST_MAX)), { expirationTtl: (RUN_KEEP_DAYS + 2) * 86400 });
    await this._mut(x => { x.waitChild = { id, use: t.id }; x.children = (x.children || 0) + 1; x.inflight = null; });
    await this._ev({ type: 'delegate', child: id, task: task.slice(0, 500), tools, rounds, folder });
    return { waiting: true };
  }
  /* The parent waits on its helper between alarms and takes its report as
     the delegate step's result. */
  async _childBack(run){
    const env = this.env, w = run.waitChild;
    let f = null;
    try { const r = await env.AMV_RUNS.get(env.AMV_RUNS.idFromName(w.id)).fetch(new Request('https://run/final')); f = r.ok ? await r.json() : null; }
    catch (e) { f = null; }
    if (f && ['done', 'failed', 'stopped'].indexOf(f.status) < 0) { await this.st.setAlarm(Date.now() + 3000); return; }
    const ok = !!f && f.status === 'done';
    const text = (f ? 'The helper run (' + w.id + ') ended ' + f.status + '. Its last words:\n' + String(f.text || '(none)') : 'The helper run could not be read; treat its work as unconfirmed.').slice(0, RUN_RESULT_MAX);
    await this._mut(x => { x.waitChild = null; if (f && f.usage) { x.tokIn = (x.tokIn || 0) + (+f.usage.in || 0); x.tokOut = (x.tokOut || 0) + (+f.usage.out || 0); x.usd = (x.usd || 0) + (+f.usage.usd || 0); } });
    await this._ev({ type: 'result', name: 'delegate', ok, text: text.slice(0, 2000) });
    await this._msg({ role: 'user', content: [{ type: 'tool_result', tool_use_id: w.use, content: text, is_error: !ok }] });
    await this.st.setAlarm(Date.now() + 10);
  }
  async _sh(run, command, timeout){
    const env = this.env, stub = await _computerStub(env, run.owner);
    await _computerBillAwake(env, run.owner, Date.now());
    const r = await _computerCall(env, stub, '/amv-bridge/exec', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command, cwd: run.folder, timeout: timeout || 120000 }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, exit: r.ok ? d.exitCode : null, out: String(d.stdout || '') + String(d.stderr || '') };
  }
  async _parallel(run, t, n){
    const env = this.env, i = t.input || {};
    if (n > 1) return { text: 'Use delegate_parallel alone, in a message of its own; nothing was handed over.' };
    const parts = (Array.isArray(i.parts) ? i.parts : []).slice(0, RUN_PARTS_MAX + 1).map(x => ({
      task: String((x && x.task) || '').trim().slice(0, RUN_PROMPT_MAX),
      tools: Array.isArray(x && x.tools) ? [...new Set(x.tools.map(String))].filter(y => RUN_TOOLS.some(r => r.name === y)) : [],
      rounds: Math.max(1, Math.min(RUN_CHILD_MAX_ROUNDS, Math.floor(+(x && x.rounds)) || 5)) }));
    if (parts.length < 2 || parts.length > RUN_PARTS_MAX) return { text: 'delegate_parallel takes 2 or 3 parts; nothing was handed over. For one part, use delegate.' };
    if (parts.some(x => !x.task || !x.tools.length)) return { text: 'Each part needs a task and at least one of the tools run_command, read_file, write_file, list_dir; nothing was handed over.' };
    if ((run.children || 0) + parts.length > RUN_CHILDREN_MAX) return { text: 'This run can hand off ' + RUN_CHILDREN_MAX + ' parts in all and has used ' + (run.children || 0) + '; nothing was handed over.' };
    const tag = 'p' + [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(16).padStart(2, '0')).join('');
    const up = '../'.repeat(String(run.folder).split('/').length), rel = '.amv-parts/' + tag;
    /* The copies: the project as it stands now - committed, changed and new
       files alike - each with a starting commit of its own to diff against. */
    const prep = 'set -e; git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo AMV_NOT_GIT; exit 3; }; '
      + '[ "$(git rev-parse --show-toplevel)" = "$(pwd -P)" ] || { echo AMV_NOT_TOP; exit 4; }; '
      + 'git rev-parse -q --verify HEAD >/dev/null || { echo AMV_NO_COMMIT; exit 5; }; '
      + 'R=' + _runQ(up + rel) + '; mkdir -p "$R"; R=$(cd "$R" && pwd -P); git diff --binary HEAD > "$R/base.patch"; '
      + 'for k in ' + parts.map((_, k) => k + 1).join(' ') + '; do git worktree add -q --detach "$R/$k" HEAD; '
      + '[ -s "$R/base.patch" ] && git -C "$R/$k" apply --whitespace=nowarn "$R/base.patch"; '
      + 'git ls-files -o --exclude-standard -z | tar --null -T - -cf - | tar -xf - -C "$R/$k"; '
      + 'git -C "$R/$k" add -A && git -C "$R/$k" -c user.name=AMV -c user.email=workspace@amv.invalid commit -q --no-verify --allow-empty -m amv-start; git -C "$R/$k" rev-parse HEAD > "$R/$k.base"; done; echo AMV_READY';
    let r;
    try { r = await this._sh(run, prep); } catch (e) { r = { ok: false, exit: null, out: '' }; }
    if (!/AMV_READY/.test(r.out)) {
      const why = /AMV_NOT_GIT/.test(r.out) ? 'the project folder is not a git repository' : /AMV_NOT_TOP/.test(r.out) ? 'the project folder is not the top of its git repository' : /AMV_NO_COMMIT/.test(r.out) ? 'the repository has no commit yet' : 'the copies could not be made (' + r.out.trim().slice(0, 300) + ')';
      try { await this._sh(run, 'R=' + _runQ(up + rel) + '; for d in "$R"/*/; do [ -d "$d" ] && git worktree remove --force "$d"; done; git worktree prune; for f in "$R"/*.patch "$R"/*.base; do [ -f "$f" ] && rm -- "$f"; done; rmdir "$R"; true', 60000); } catch (e) { /* nothing was handed over; a leftover folder is outside the project */ }
      return { text: 'Nothing was handed over: ' + why + '. Use delegate for one part, or do the work here.' };
    }
    const ids = [];
    for (let k = 0; k < parts.length; k++) {
      const id = 'run_' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
      const folder = rel + '/' + (k + 1);
      const ok = (await env.AMV_RUNS.get(env.AMV_RUNS.idFromName(id)).fetch(new Request('https://run/init', { method: 'POST',
        body: JSON.stringify({ id, owner: run.owner, prompt: parts[k].task, folder, model: run.model, tools: parts[k].tools, maxRounds: parts[k].rounds, parent: run.id, never: run.never || [] }) }))).ok;
      ids.push(ok ? id : null);
      if (ok) {
        const list = JSON.parse(await env.AMV_KV.get('runs:' + run.owner) || '[]');
        await env.AMV_KV.put('runs:' + run.owner, JSON.stringify([{ id, at: Date.now(), folder, parent: run.id }].concat(list).slice(0, RUN_LIST_MAX)), { expirationTtl: (RUN_KEEP_DAYS + 2) * 86400 });
      }
    }
    await this._mut(x => { x.waitParts = { use: t.id, tag, ids, tasks: parts.map(p => p.task.slice(0, 200)) }; x.children = (x.children || 0) + parts.length; x.inflight = null; });
    await this._ev({ type: 'parallel', phase: 'start', parts: parts.map((p, k) => ({ k: k + 1, task: p.task.slice(0, 300), tools: p.tools, rounds: p.rounds, started: !!ids[k] })) });
    return { waiting: true };
  }
  /* All back: each part applied in turn, a collision named and kept, the
     copies removed, and the check run on what came of it. */
  async _partsBack(run){
    const env = this.env, w = run.waitParts, fin = [];
    for (const id of w.ids) {
      if (!id) { fin.push({ status: 'failed', text: 'It could not be started.' }); continue; }
      let f = null;
      try { const r = await env.AMV_RUNS.get(env.AMV_RUNS.idFromName(id)).fetch(new Request('https://run/final')); f = r.ok ? await r.json() : null; } catch (e) { f = null; }
      if (f && ['done', 'failed', 'stopped'].indexOf(f.status) < 0) { await this.st.setAlarm(Date.now() + 3000); return; }
      fin.push(f || { status: 'unknown', text: 'It could not be read.' });
    }
    const up = '../'.repeat(String(run.folder).split('/').length), R = up + '.amv-parts/' + w.tag, out = [];
    for (let k = 0; k < w.ids.length; k++) {
      const f = fin[k], take = f.status === 'done';
      const cmd = 'R=' + _runQ(R) + '; R=$(cd "$R" && pwd -P); W="$R/' + (k + 1) + '"; P="$R/' + (k + 1) + '.patch"; [ -d "$W" ] || { echo AMV_GONE; exit 0; }; '
        + 'B=$(cat "$R/' + (k + 1) + '.base"); git -C "$W" add -A && git -C "$W" diff --cached --binary "$B" > "$P"; [ -s "$P" ] || { rm -- "$P"; echo AMV_EMPTY; exit 0; }; '
        + 'git -C "$W" diff --cached --name-only "$B" | head -40 | sed "s/^/AMV_FILE /"; '
        + (take ? 'if git apply --check --whitespace=nowarn "$P" 2> "$R/err"; then git apply --whitespace=nowarn "$P" && rm -- "$P" && echo AMV_APPLIED; else echo AMV_COLLIDES; sed -n "s/^error: \\(patch failed: \\)\\{0,1\\}\\([^:]*\\):.*/AMV_AT \\2/p" "$R/err" | sort -u | head -20; fi'
          : 'echo AMV_KEPT');
      let r;
      try { r = await this._sh(run, cmd); } catch (e) { r = { ok: false, out: '' }; }
      const files = [...r.out.matchAll(/^AMV_FILE (.+)$/gm)].map(m => m[1]), at = [...new Set([...r.out.matchAll(/^AMV_AT (.+)$/gm)].map(m => m[1]))];
      const state = /AMV_APPLIED/.test(r.out) ? 'applied' : /AMV_COLLIDES/.test(r.out) ? 'collides' : /AMV_EMPTY/.test(r.out) ? 'nothing' : /AMV_KEPT/.test(r.out) ? 'kept' : 'unread';
      out.push({ k: k + 1, status: f.status, state, files: files.slice(0, 20), at: at.slice(0, 20), words: String(f.text || '').slice(0, 1200), usage: f.usage });
    }
    const kept = out.filter(x => x.state === 'collides' || x.state === 'kept');
    try {
      await this._sh(run, 'R=' + _runQ(R) + '; for d in "$R"/*/; do [ -d "$d" ] && git worktree remove --force "$d"; done; git worktree prune; for f in "$R/base.patch" "$R/err" "$R"/*.base; do [ -f "$f" ] && rm -- "$f"; done; rmdir "$R" 2>/dev/null; rmdir ' + _runQ(up + '.amv-parts') + ' 2>/dev/null; true', 60000);
    } catch (e) { /* the copies are outside the project; a leftover one changes nothing in it */ }
    let check = null;
    if (run.check) { const c = await this._check('merged'); check = { exit: c.exit, out: String(c.out || '').slice(0, 1500) }; }
    const said = out.map(x => 'Part ' + x.k + ' (' + (w.tasks[x.k - 1] || '') + ') ended ' + x.status + '. '
      + (x.state === 'applied' ? 'Its changes were applied: ' + x.files.join(', ') + '.'
        : x.state === 'collides' ? 'Its changes COLLIDE with an earlier part in ' + (x.at.join(', ') || x.files.join(', ')) + ', so they were NOT applied. Its patch is kept at .amv-parts/' + w.tag + '/' + x.k + '.patch (outside the project); apply what is needed by hand.'
        : x.state === 'kept' ? 'It did not finish, so its changes (' + x.files.join(', ') + ') were NOT applied; its patch is kept at .amv-parts/' + w.tag + '/' + x.k + '.patch.'
        : x.state === 'nothing' ? 'It changed nothing.' : 'What it changed could not be read; treat it as not applied.')
      + ' Its last words: ' + (x.words || '(none)')).join('\n\n')
      + (check ? '\n\nThe check after applying them: ' + (check.exit === null ? 'it could not be run.' : 'exit ' + check.exit + '\n' + check.out) : '');
    await this._mut(x => { x.waitParts = null; for (const p of out) if (p.usage) { x.tokIn = (x.tokIn || 0) + (+p.usage.in || 0); x.tokOut = (x.tokOut || 0) + (+p.usage.out || 0); x.usd = (x.usd || 0) + (+p.usage.usd || 0); } });
    const okAll = out.every(x => x.status === 'done' && (x.state === 'applied' || x.state === 'nothing')) && (!check || check.exit === 0);
    await this._ev({ type: 'parallel', phase: 'end', parts: out.map(x => ({ k: x.k, status: x.status, state: x.state, files: x.files, at: x.at })), check: check ? { exit: check.exit } : null, kept: kept.length });
    await this._ev({ type: 'result', name: 'delegate_parallel', ok: okAll, text: said.slice(0, 2000) });
    await this._msg({ role: 'user', content: [{ type: 'tool_result', tool_use_id: w.use, content: said.slice(0, RUN_RESULT_MAX), is_error: !okAll }] });
    await this.st.setAlarm(Date.now() + 10);
  }
  /* Test files, fingerprinted beside each run of the check: a "fixed" that
     came from editing the tests is not the same thing as a fix, so the
     verdict names any test file that changed. A fixed command - nothing the
     person or the model wrote goes into it. */
  async _testPrints(){
    const env = this.env, run = await this.st.get('run');
    try {
      const stub = await _computerStub(env, run.owner);
      const r = await _computerCall(env, stub, '/amv-bridge/exec', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: RUN_TEST_PRINTS, cwd: run.folder, timeout: 30000 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.exitCode !== 0) return null;
      const out = {};
      for (const line of String(d.stdout || '').split('\n')) { const m = /^([0-9a-f]{64})\s+\*?\.?\/?(.+)$/.exec(line.trim()); if (m && Object.keys(out).length < RUN_TEST_MAX) out[m[2].slice(0, 300)] = m[1]; }
      return out;
    } catch (e) { return null; }
  }
    /* THE RANGES A REPORT CITES, LOOKED UP (Dec 12, research F045). Every
     file:line or file:start-end in the run's final words is read from the
     workspace; a range that is not there is named, so an invented citation
     shows instead of reading like evidence. */
  async _cites(run){
    const last = [...(await this.st.list({ prefix: 'e:', reverse: true, limit: 60 })).values()].find(e => e.type === 'text');
    const text = last ? String(last.text || '') : '';
    const seen = new Map();
    for (const m of text.matchAll(/(?:^|[\s(`'"\[])((?:[\w.-]+\/)*[\w.-]+\.[A-Za-z0-9]{1,8}):(\d{1,6})(?:[-–](\d{1,6}))?\b/g)) {
      const key = m[1] + ':' + m[2] + (m[3] ? '-' + m[3] : '');
      if (!seen.has(key) && seen.size < 20) seen.set(key, { path: m[1], a: +m[2], b: +(m[3] || m[2]) });
    }
    if (!seen.size) return null;
    const env = this.env, bad = [];
    let stub = null;
    for (const [key, c] of seen) {
      const path = _runPath(run.folder, c.path);
      let ok = false;
      if (path && c.a >= 1 && c.b >= c.a) {
        try {
          if (!stub) stub = await _computerStub(env, run.owner);
          const r = await _computerCall(env, stub, '/amv-bridge/read', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }) });
          const d = await r.json().catch(() => ({}));
          if (r.ok) { const n = String(d.content || '').split('\n').length; ok = c.b <= n; }
        } catch (e) { ok = false; }
      }
      if (!ok) bad.push(key);
    }
    const res = { total: seen.size, bad };
    await this._mut(x => { x.cites = res; });
    await this._ev({ type: 'cites', total: res.total, bad: bad.slice(0, 10) });
    return res;
  }
  async _finish(lead){
    const c = await this._cites(await this.st.get('run'));
    const cs = !c ? '' : (c.bad.length ? 'Of ' + c.total + ' file ranges its report cites, ' + c.bad.length + ' ' + (c.bad.length === 1 ? 'is' : 'are') + ' not in the files: ' + c.bad.slice(0, 5).join(', ') + '.' : 'All ' + c.total + ' file ranges its report cites are in the files.');
    const run = await this.st.get('run');
    if (!run.check || (await this.st.get('stop'))) return this._end('done', (lead || 'Done.') + (cs ? ' ' + cs : ''));
    const after = await this._check('after'), before = run.before || { exit: null };
    const verdict = before.exit === null || after.exit === null ? 'unchecked'
      : before.exit !== 0 && after.exit === 0 ? 'fixed' : before.exit === 0 && after.exit === 0 ? 'passing'
      : before.exit === 0 ? 'broke' : 'failing';
    /* Fingerprints that could not be taken claim nothing either way. */
    let touched = [], unseen = !before.tests;
    if (before.tests) {
      const now = await this._testPrints();
      if (!now) unseen = true;
      else {
        const names = new Set(Object.keys(before.tests).concat(Object.keys(now)));
        touched = [...names].filter(n => before.tests[n] !== now[n]).sort().slice(0, 20);
      }
    }
    await this._mut(r => { r.verdict = verdict; r.testsChanged = touched; });
    if (touched.length) await this._ev({ type: 'tests', files: touched, text: 'Test files changed during the run: ' + touched.slice(0, 6).join(', ') + (touched.length > 6 ? ', …' : '') + '. Read them to be sure no test was weakened.' });
    const said = { fixed: 'The check failed before and passes now.', passing: 'The check passed before and still passes.',
      broke: 'The check passed before and fails now.', failing: 'The check still fails.', unchecked: 'The check could not be run, so this is not confirmed.' }[verdict];
    await this._mut(r => { r.testsUnseen = unseen; });
    return this._end('done', (lead ? lead + ' ' : 'Done. ') + said + (cs ? ' ' + cs : '') + (touched.length ? ' ' + 'Test files changed too - read them before trusting this.' : unseen ? ' ' + 'AMV could not tell whether test files changed.' : ''));
  }
  async fetch(request){
    const u = new URL(request.url), p = u.pathname;
    if (p === '/init') {
      if (await this.st.get('run')) return json({ error: 'exists' }, 409);
      const b = await request.json().catch(() => ({}));
      await this.st.put('run', { id: b.id, owner: b.owner, folder: b.folder, model: b.model || 'amv-core', check: _runCheck(b.check) || '', never: _runNeverClean(b.never), status: 'running', round: 0, seq: 0, msgs: 0, created: Date.now(),
        ...(Array.isArray(b.tools) ? { tools: b.tools.filter(n => RUN_TOOLS.some(t => t.name === n)), maxRounds: Math.max(1, Math.min(RUN_CHILD_MAX_ROUNDS, Math.floor(+b.maxRounds) || 5)), parent: String(b.parent || '').slice(0, 40) } : {}) });
      await this._msg({ role: 'user', content: String(b.prompt || '').slice(0, RUN_PROMPT_MAX) });
      await this._ev({ type: 'status', status: 'running', text: 'Started in your cloud workspace.' });
      await this.st.setAlarm(Date.now() + 10);
      return json({ ok: true });
    }
    const run = await this.st.get('run');
    if (!run) return json({ error: 'not_found' }, 404);
    if (p === '/info') return json({ ok: true, owner: run.owner, status: run.status, round: run.round, seq: run.seq, created: run.created, folder: run.folder, verdict: run.verdict || null });
    if (p === '/events') {
      const after = Math.max(0, Math.floor(+u.searchParams.get('after') || 0));
      const list = await this.st.list({ prefix: 'e:', start: 'e:' + _runPad(after + 1), limit: 200 });
      return json({ ok: true, status: run.status, seq: run.seq, verdict: run.verdict || null, testsChanged: run.testsChanged || [], testsUnseen: !!run.testsUnseen, cites: run.cites || null, usage: _runUsage(run), events: [...list.values()] });
    }
    /* Account erasure: everything this run holds - the prompt, every message
       and step - goes, and no alarm is left to wake it. */
    if (p === '/erase') {
      await this.st.deleteAlarm();
      await this.st.deleteAll();
      return json({ ok: true });
    }
    /* What a helper run came to: how it ended and its last words. */
    if (p === '/final') {
      const last = [...(await this.st.list({ prefix: 'e:', reverse: true, limit: 60 })).values()].find(e => e.type === 'text');
      return json({ ok: true, status: run.status, verdict: run.verdict || null, text: last ? last.text : '', usage: _runUsage(run) });
    }
    if (p === '/stop') {
      if (['done', 'failed', 'stopped'].indexOf(run.status) >= 0) return json({ ok: true, status: run.status });
      if (run.waitChild) { try { await this.env.AMV_RUNS.get(this.env.AMV_RUNS.idFromName(run.waitChild.id)).fetch(new Request('https://run/stop', { method: 'POST' })); } catch (e) { /* the helper is stopped by its own budget if this does not reach it */ } }
      for (const cid of (run.waitParts && run.waitParts.ids) || []) { if (cid) { try { await this.env.AMV_RUNS.get(this.env.AMV_RUNS.idFromName(cid)).fetch(new Request('https://run/stop', { method: 'POST' })); } catch (e) { /* each helper is stopped by its own budget if this does not reach it */ } } }
      await this.st.put('stop', true);
      await this._mut(r => { r.status = 'stopping'; });
      await this._ev({ type: 'status', status: 'stopping', text: 'Stopping - nothing new starts after the step running now.' });
      await this.st.setAlarm(Date.now() + 10);
      return json({ ok: true, status: 'stopping' });
    }
    return json({ error: 'not_found' }, 404);
  }
  async alarm(){
    const env = this.env;
    let run = await this.st.get('run');
    if (!run) return;
    /* Kept RUN_KEEP_DAYS after it ended, then gone entirely. */
    if (['done', 'failed', 'stopped'].indexOf(run.status) >= 0) {
      if (run.ended && Date.now() >= run.ended + RUN_KEEP_DAYS * 86400000) await this.st.deleteAll();
      return;
    }
    if (run.waitChild) return this._childBack(run);
    if (run.waitParts) return this._partsBack(run);
    if (await this.st.get('stop')) return this._end('stopped', 'Stopped. Nothing more ran after this.');
    /* The last attempt died with a tool in flight: it is not run again. */
    if (run.inflight) {
      const f = run.inflight;
      await this._mut(r => { r.inflight = null; });
      await this._ev({ type: 'result', name: f.name, ok: false, text: 'Interrupted - this step was not run again. It may or may not have finished.' });
      await this._msg({ role: 'user', content: [{ type: 'tool_result', tool_use_id: f.id, content: 'This step was interrupted and was not run again; it may or may not have finished. Check before relying on it.', is_error: true }] });
    }
    if (run.round >= _runMax(run)) return this._finish('Stopped at the limit of ' + _runMax(run) + ' rounds.');
    if ((await env.AMV_KV.get('GLOBAL_KILL')) === '1') { await this.st.setAlarm(Date.now() + 5 * 60000); return; }
    const user = await _principalOf(env, run.owner, null, { via: 'run' });
    if (!user) return this._end('failed', 'The account this run belongs to no longer exists.');
    const cap = _computerCap(user);
    if (!cap) return this._end('failed', 'The cloud workspace comes with Pro and above, so this run stopped.');
    if ((await _computerUsedSeconds(env, run.owner)) >= cap * 60) return this._end('failed', 'This month’s cloud workspace minutes are used, so this run stopped.');
    if (run.check && !run.before) run = Object.assign(run, { before: await this._check('before') });
    run = await this._mut(r => { r.round += 1; });
    const messages = await this._messages();
    const req = new Request('https://run.amv.internal/v1/messages', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AMV-Request-Id': 'r' + String(run.id).slice(4, 16) + 'n' + run.round },
      body: JSON.stringify({ model: run.model, max_tokens: 8000, system: _runSystem(run.folder, run), messages, tools: _runToolsFor(run), stream: true }) });
    const ctx = { waitUntil: (pr) => { try { this.state.waitUntil(pr); } catch (e) { /* an object without waitUntil: the promise still runs, unawaited */ } }, passThroughOnException(){} };
    let res;
    try { res = await aiProxy(req, env, ctx, user); }
    catch (e) { await this._mut(r => { r.round -= 1; }); await this.st.setAlarm(Date.now() + 60000); return; }
    if (!res.ok) {
      let d = {}; try { d = await res.json(); } catch (e) { /* a refusal without a JSON body: judged by its status below */ }
      const code = String(d.code || '');
      if (RUN_WAIT_CODES.has(code) || (!code && (res.status === 429 || res.status >= 500))) {
        const ra = Math.min(3600, Math.max(60, +res.headers.get('Retry-After') || 60));
        await this._mut(r => { r.round -= 1; });
        await this._ev({ type: 'status', status: 'waiting', text: 'Waiting ' + Math.round(ra / 60) + ' min for the engine, then carrying on.' });
        await this.st.setAlarm(Date.now() + ra * 1000);
        return;
      }
      const said = d.error && typeof d.error === 'object' ? d.error.message : d.error;
      return this._end('failed', String(said || 'The engine refused this run.').slice(0, 400));
    }
    const sse = _sseRead(await res.text(), res.headers.get('X-AMV-Engine') || run.model);
    if (sse.streamError || !sse.stop || !sse.ended) return this._end('failed', 'The engine stopped before it said it was finished, so the run stopped here.');
    const content = Array.isArray(sse.message && sse.message.content) ? sse.message.content : [];
    /* WHAT IT COST (Dec 12, research F108): tokens and engine cost per round,
       at the engine's own rates (never under $3 / $15 a million), summed. */
    { const u = (sse.message && sse.message.usage) || {}, inT = +u.input_tokens || 0, outT = +u.output_tokens || 0;
      const usd = _autoCostUSD({ input: inT, output: outT }, res.headers.get('X-AMV-Engine') || run.model);
      await this._mut(x => { x.tokIn = (x.tokIn || 0) + inT; x.tokOut = (x.tokOut || 0) + outT; x.usd = (x.usd || 0) + usd; }); }
    await this._msg({ role: 'assistant', content });
    for (const b of content) if (b && b.type === 'text' && b.text) await this._ev({ type: 'text', text: String(b.text).slice(0, RUN_TEXT_MAX) });
    const uses = content.filter(b => b && b.type === 'tool_use');
    if (!uses.length || sse.message.stop_reason !== 'tool_use') return this._finish('');
    const results = [];
    let stub = null;
    for (const t of uses) {
      if (await this.st.get('stop')) { results.push({ type: 'tool_result', tool_use_id: t.id, content: 'Stopped by the person before this ran.', is_error: true }); continue; }
      if (t.name === 'keep_plan') {
        const plan = String((t.input || {}).plan || '').trim().slice(0, RUN_PLAN_MAX);
        if (plan) await this._mut(x => { x.plan = plan; });
        await this._ev({ type: 'plan', text: plan.slice(0, 2000) });
        results.push({ type: 'tool_result', tool_use_id: t.id, content: plan ? 'Plan kept. It will be shown to you at the start of every round.' : 'An empty plan was not kept.', is_error: !plan });
        continue;
      }
      if (t.name === 'delegate_parallel' && !Array.isArray(run.tools)) {
        await this._ev({ type: 'tool', name: 'delegate_parallel', input: _runShow(t.name, t.input) });
        const d = await this._parallel(run, t, uses.length);
        if (d.waiting) { await this.st.setAlarm(Date.now() + 3000); return; }
        await this._ev({ type: 'result', name: 'delegate_parallel', ok: false, text: d.text });
        results.push({ type: 'tool_result', tool_use_id: t.id, content: d.text, is_error: true });
        continue;
      }
      if (t.name === 'delegate' && !Array.isArray(run.tools)) {
        const d = await this._delegate(run, t, uses.length);
        if (d.waiting) { await this.st.setAlarm(Date.now() + 3000); return; }
        await this._ev({ type: 'result', name: 'delegate', ok: false, text: d.text });
        results.push({ type: 'tool_result', tool_use_id: t.id, content: d.text, is_error: true });
        continue;
      }
      const allowed = _runToolsFor(run).some(x => x.name === t.name);
      await this._mut(r => { r.inflight = { id: t.id, name: t.name }; });
      await this._ev({ type: 'tool', name: String(t.name).slice(0, 40), input: _runShow(t.name, t.input) });
      let ok = false, text = '';
      try {
        if (!allowed) text = 'There is no tool called ' + String(t.name).slice(0, 40) + ' in this run.';
        else {
          if (t.name === 'run_command') {
            const team = await _runTeamNever(env, run.owner);
            /* Rules that cannot be read are not "no rules": nothing runs. */
            const rule = team === null ? '(your team\u2019s rules could not be read)' : _runNeverMatch((t.input || {}).command, (run.never || []).concat(team));
            if (rule) {
              const theirs = (run.never || []).some(r => r.toLowerCase() === rule.toLowerCase());
              await this._mut(r => { r.inflight = null; });
              const said = team === null ? 'Refused: AMV could not read the team\u2019s rules for commands just now, so no command runs until it can. Nothing was run.' : 'Refused: ' + (theirs ? 'the person' : 'the person\u2019s team') + ' told AMV never to run "' + rule + '". Do not try another way to do the same thing. Say what you would have run, and that they can run it themselves.';
              await this._ev({ type: 'result', name: 'run_command', ok: false, text: said });
              results.push({ type: 'tool_result', tool_use_id: t.id, content: said, is_error: true });
              continue;
            }
          }
          if (!stub) { stub = await _computerStub(env, run.owner); await _runEnsure(env, stub, run.folder); }
          await _computerBillAwake(env, run.owner, Date.now());
          const reads = Object.assign({}, run.reads || {});
          const out = await _runTool(env, stub, run.folder, t.name, t.input || {}, reads);
          ok = out.ok; text = out.text;
          const keys = Object.keys(reads);
          if (keys.length) { const kept = Object.fromEntries(keys.slice(-200).map(k => [k, reads[k]])); run.reads = kept; await this._mut(x => { x.reads = kept; }); }
        }
      } catch (e) { ok = false; text = 'The cloud workspace could not be reached for this step.'; }
      text = String(text).slice(0, RUN_RESULT_MAX);
      await this._mut(r => { r.inflight = null; });
      await this._ev({ type: 'result', name: String(t.name).slice(0, 40), ok, text: text.slice(0, 2000) });
      results.push({ type: 'tool_result', tool_use_id: t.id, content: text || '(no output)', is_error: !ok });
    }
    await this._msg({ role: 'user', content: results });
    await this.st.setAlarm(Date.now() + 10);
  }
}
/* What an event shows of a tool's input: the command, or the path - never a
   whole file's content. */
function _runShow(name, input){
  const i = input || {};
  if (name === 'run_command') return { command: String(i.command || '').slice(0, 500), cwd: String(i.cwd || '').slice(0, 120) };
  if (name === 'delegate') return { task: String(i.task || '').slice(0, 300), tools: Array.isArray(i.tools) ? i.tools.slice(0, 4).map(String) : [], rounds: +i.rounds || 5 };
  if (name === 'delegate_parallel') return { parts: (Array.isArray(i.parts) ? i.parts : []).slice(0, RUN_PARTS_MAX).map(x => String((x && x.task) || '').slice(0, 200)) };
  if (name === 'write_file') return { path: String(i.path || '').slice(0, 240), bytes: String(i.content || '').length };
  return { path: String(i.path || '').slice(0, 240) };
}
/* A fresh machine has no project folder yet, and a command cannot start in a
   folder that does not exist. The name was checked by _runFolder (plain
   letters, digits, dot, dash, underscore), and is quoted besides. */
async function _runEnsure(env, stub, folder){
  if (!_runFolder(folder)) return;
  await _computerCall(env, stub, '/amv-bridge/exec', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: "mkdir -p -- '" + folder + "'", cwd: '.', timeout: 10000 }) });
}
/* WHAT A READ SAW (Dec 12, research F024). Each file a run reads is
   fingerprinted; writing it is refused if it changed since (a helper, a
   command, or the person got there first), and an existing file the run has
   never read is not overwritten blind. */
async function _runFp(text){
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function _runTool(env, stub, folder, name, i, reads){
  reads = reads || {};
  const call = async (route, payload) => {
    const r = await _computerCall(env, stub, '/amv-bridge/' + route, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const d = await r.json().catch(() => ({}));
    return { r, d };
  };
  if (name === 'run_command') {
    const cwd = _runPath(folder, i.cwd || ''); if (!cwd) return { ok: false, text: 'That folder is outside the project.' };
    const { r, d } = await call('exec', { command: String(i.command || '').slice(0, 4000), cwd, timeout: Math.max(1000, Math.min(120000, +i.timeout || 120000)) });
    if (!r.ok) return { ok: false, text: String(d.error || 'The command was refused.') };
    /* A program that is not installed is said as such (research T007), the
       same sentence the page gives for the person's own computer. */
    const miss = d.exitCode === 127 && /(?:^|\n)(?:[^\n]*?:\s*)?(?:\d+:\s*)?([\w.+-]+): (?:command )?not found/.exec(String(d.stderr || ''));
    return { ok: d.exitCode === 0, text: (miss ? 'NOT INSTALLED: ' + miss[1] + ' is not on this computer, so this command did not run and produced no output of its own. Say that it is missing - do not describe output it did not give. Installing it is a separate command, only if the person agrees.\n' : '')
      + 'exit ' + d.exitCode + '\n' + String(d.stdout || '') + (d.stderr ? '\n[stderr]\n' + String(d.stderr) : '') };
  }
  const path = _runPath(folder, i.path || ''); if (!path) return { ok: false, text: 'That path is outside the project.' };
  if (name === 'read_file') {
    const { r, d } = await call('read', { path });
    if (!r.ok) return { ok: false, text: String(d.error || 'It could not be read.') };
    reads[path] = await _runFp(String(d.content || ''));
    return { ok: true, text: String(d.content || '') };
  }
  if (name === 'write_file') {
    const now = await call('read', { path });
    if (now.r.ok) {
      const fp = await _runFp(String(now.d.content || ''));
      if (!reads[path]) return { ok: false, text: 'Not written: ' + String(i.path || '') + ' already exists and this run has not read it. Read it first, then write the whole file.' };
      if (reads[path] !== fp) return { ok: false, text: 'Not written: ' + String(i.path || '') + ' changed since this run read it. Read it again and work from what is there now.' };
    }
    const content = String(i.content || '');
    const { r, d } = await call('write', { path, content });
    if (!r.ok) return { ok: false, text: String(d.error || 'It could not be written.') };
    reads[path] = await _runFp(content);
    return { ok: true, text: 'Wrote ' + String(i.path || '') };
  }
  if (name === 'list_dir') { const { r, d } = await call('list', { path }); return r.ok ? { ok: true, text: (d.entries || []).map(e => (e.dir ? e.name + '/' : e.name)).join('\n') || '(empty)' } : { ok: false, text: String(d.error || 'It could not be listed.') }; }
  return { ok: false, text: 'Unknown tool.' };
}

function _runsOn(env){ return !!(env && env.AMV_RUNS && _computerOn(env)); }
async function _runOwned(env, user, id){
  if (!/^run_[a-f0-9]{24}$/.test(String(id || ''))) return { res: json({ error: 'not_found' }, 404) };
  const stub = env.AMV_RUNS.get(env.AMV_RUNS.idFromName(id));
  const r = await stub.fetch(new Request('https://run/info'));
  const d = await r.json().catch(() => ({}));
  /* Somebody else's run reads exactly like no run. */
  if (!r.ok || d.owner !== user.email) return { res: json({ error: 'not_found' }, 404) };
  return { stub, info: d };
}
async function runCreate(request, env){
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const limited = await guardAction(env, 'runs:' + user.email, 6, 100, 'cloud runs');
  if (limited) return limited;
  if (!_runsOn(env)) return json({ error: 'Runs that keep going without this tab are not switched on for this deployment yet.', code: 'needs_service' }, 503);
  const cap = _computerCap(user);
  if (!cap) return json({ error: 'Runs in the cloud workspace come with Pro and above.', code: 'plan_required', minPlan: COMPUTER_MIN_PLAN }, 402);
  if ((await _computerUsedSeconds(env, user.email)) >= cap * 60) return json({ error: 'This month’s cloud workspace minutes are used.', code: 'computer_minutes' }, 429);
  const b = await request.json().catch(() => ({}));
  const prompt = String(b.prompt || '').trim();
  if (!prompt) return json({ error: 'Say what the run should do.', code: 'bad_request' }, 400);
  const folder = _runFolder(b.folder);
  if (!folder) return json({ error: 'Name a folder inside your workspace.', code: 'bad_folder' }, 400);
  if (b.check != null && String(b.check).trim() && !_runCheck(b.check)) return json({ error: 'The check must be one line of at most 500 characters.', code: 'bad_check' }, 400);
  const id = 'run_' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
  const stub = env.AMV_RUNS.get(env.AMV_RUNS.idFromName(id));
  const r = await stub.fetch(new Request('https://run/init', { method: 'POST', body: JSON.stringify({ id, owner: user.email, prompt: prompt.slice(0, RUN_PROMPT_MAX), folder, check: _runCheck(b.check) || '', never: _runNeverClean(b.never), model: typeof b.model === 'string' ? b.model.slice(0, 60) : '' }) }));
  if (!r.ok) return json({ error: 'The run could not be started. Nothing ran.' }, 502);
  const list = JSON.parse(await env.AMV_KV.get('runs:' + user.email) || '[]');
  await env.AMV_KV.put('runs:' + user.email, JSON.stringify([{ id, at: Date.now(), folder }].concat(list).slice(0, RUN_LIST_MAX)), { expirationTtl: (RUN_KEEP_DAYS + 2) * 86400 });
  audit(env, 'run_started', { by: user.email, run: id, folder });
  return json({ ok: true, id, folder });
}
async function runEvents(request, env){
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  if (!_runsOn(env)) return json({ error: 'not switched on', code: 'needs_service' }, 503);
  /* A watching tab asks about every two seconds; this is several times that. */
  const limited = await guardAction(env, 'runread:' + user.email, 90, 20000, 'reading a run');
  if (limited) return limited;
  const b = await request.json().catch(() => ({}));
  const o = await _runOwned(env, user, b.id);
  if (o.res) return o.res;
  const r = await o.stub.fetch(new Request('https://run/events?after=' + Math.max(0, Math.floor(+b.after || 0))));
  return json(await r.json().catch(() => ({ error: 'unreadable' })), r.status);
}
async function runStop(request, env){
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  if (!_runsOn(env)) return json({ error: 'not switched on', code: 'needs_service' }, 503);
  const limited = await guardAction(env, 'runstop:' + user.email, 10, 300, 'stopping runs');
  if (limited) return limited;
  const b = await request.json().catch(() => ({}));
  const o = await _runOwned(env, user, b.id);
  if (o.res) return o.res;
  const r = await o.stub.fetch(new Request('https://run/stop', { method: 'POST' }));
  audit(env, 'run_stop', { by: user.email, run: b.id });
  return json(await r.json().catch(() => ({ error: 'unreadable' })), r.status);
}

/* A RUN KEEPS WHAT IT STARTED IN (Build 20 audit, Nov 30 2026).

   An outside audit took the real functions out of the app, ran them with
   controlled promises - an answer that arrives after the person has moved on
   - and showed work landing in the wrong place: a chat's answer in another
   chat, a design in another design, a build's site carried into the next
   build, an edit lost, a deleted session saved back, a queued instruction
   dropped, a large file's tail deleted, an audit's later findings left out, a
   cut-off program run as if finished, a handoff mixing two projects, the Team
   screen drawn over Chat. Each is driven here the same way, against the
   functions as they now are (read from app.js, the bundle the page runs), and
   asserts what should happen instead. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
import { ok, section, report, done } from '../lib/assert.mjs';
import { functionSource } from '../lib/source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = readFileSync(join(ROOT, 'app.js'), 'utf8');
const fns = (...names) => names.map(n => { const s = functionSource(APP, n); if (!s) throw new Error('not found: ' + n); return s; }).join('\n');
const ctx = (o = {}) => vm.createContext({ console, Date, Promise, setTimeout, clearTimeout, AbortController, JSON, Object, Array, String, Math, window: {}, T: x => x, toast: () => {}, ...o });
const run = (c, s) => vm.runInContext(s, c);
const tick = () => new Promise(r => setTimeout(r, 5));

/* ── Sessions ─────────────────────────────────────────────────────────── */
function sessions(extra = {}) {
  const A = { id: 'A', kind: 'dev', title: 'A', updated: 1, state: { log: [{ role: 'user', text: 'A saved' }], project: { 'index.html': { content: 'A' } }, curCode: 'A saved', deploySlug: 'site-a' } };
  const B = { id: 'B', kind: 'dev', title: 'B', updated: 2, state: { log: [{ role: 'user', text: 'B saved' }], project: { 'index.html': { content: 'B' } }, curCode: 'B saved' } };
  const timers = new Map(); let seq = 0;
  const c = ctx({ S: { tab: 'dev' }, SESSION_KINDS: { dev: { tab: 'dev' }, lab: { tab: 'lab' }, studio: { tab: 'studio' } },
    _SESSIONS: [A, B], _activeSession: { dev: 'A' }, _sessSaveTimers: {}, _resumingSession: false,
    _DEV: { log: A.state.log.slice(), project: Object.assign({}, A.state.project), curCode: 'A saved', deploySlug: 'site-a', lastHTML: '<p>A</p>', name: 'A', busy: false, stop: false },
    _LAB: {}, _STUDIO: { artifacts: [] }, _LAB_DEFAULT_CODE: '', _rid: () => String(++seq), _persistSessions: () => {}, _sessTitleFor: () => 't',
    renderHist: () => {}, _logErr: (w, e) => { throw e; }, _tombAdd: () => {},
    /* What waits to be sent in a project (waiting.js) goes with it, and so does a design still being made in it. */
    _waits: () => '', _waitDrop: (id) => { c.dropped.push(id); }, _studioStop: () => {}, dropped: [],
    /* The device's project store (big-project.js) is not part of this. */
    DEV_TURNS: 40, DEV_TURNS_MAX: 120, _devTurnN: m => (m && m.gap) || 1, _devChars: () => 0, _devOlderKeep: () => {}, _devReadBack: () => {}, _projDrop: () => {}, setTab: (t) => { c.S.tab = t; }, toasts: [],
    _TOOL_DEFAULTS: { dev: { log: [], project: {}, activePath: '', curCode: '', curLang: '', deploySlug: '', deployedOnce: false, lastHTML: '', name: '', busy: false, stop: false, ctrl: null },
                      lab: { code: '', files: [], chat: [], busy: false, deploySlug: '' }, studio: { artifacts: [], activeId: '', prompt: '' } },
    ...extra });
  c.toast = (m) => c.toasts.push(m);
  c.setTimeout = (fn) => { const id = ++seq; timers.set(id, fn); return id; };
  c.clearTimeout = (id) => timers.delete(id);
  run(c, fns('_devTurnsOut', '_sessSnapshot', '_sessHasContent', '_sessSave', '_sessTouch', '_sessFlush', '_sessResume', '_sessDelete', '_toolStateObj', '_resetToolState'));
  return { c, A, B, timers, fire: () => { for (const [id, f] of [...timers]) { timers.delete(id); f(); } } };
}

section('A build publishes to its own site, never the last one (L20-01)');
{
  const { c } = sessions();
  run(c, "_sessResume('B')");
  ok(c._DEV.deploySlug === '' && c._DEV.lastHTML === '' && c._DEV.name === '', 'B opens with no site, page or name of A\'s', { slug: c._DEV.deploySlug, name: c._DEV.name });
  run(c, "_sessResume('A')");
  ok(c._DEV.deploySlug === 'site-a', 'and A, opened again, still publishes to its own site', c._DEV.deploySlug);
}

section('An edit made just before switching is kept (L20-02)');
{
  const { c, A, fire } = sessions();
  c._DEV.curCode = 'A NEW EDIT'; run(c, "_sessTouch('dev')");
  run(c, "_sessResume('B')"); fire();
  ok(A.state.curCode === 'A NEW EDIT', 'A is saved with its last edit before B opens', A.state.curCode);
  ok(c._SESSIONS.find(s => s.id === 'B').state.curCode === 'B saved', 'and B is not overwritten with it', c._SESSIONS.find(s => s.id === 'B').state.curCode);
}

section('A deleted session is not saved back (L20-03)');
{
  const { c, fire } = sessions();
  run(c, "_sessTouch('dev')");
  run(c, "_sessDelete('A')"); fire(); run(c, "_sessFlush('dev')");
  ok(!c._SESSIONS.some(s => s.state && s.state.curCode === 'A saved'), 'neither the pending save nor a later one brings it back', c._SESSIONS.map(s => s.id));
  ok(c._DEV.curCode === '' && c._DEV.log.length === 0, 'and the workspace no longer holds it', c._DEV.curCode);
  ok(c.dropped.join() === 'A', 'and nothing that waited to be sent in it is left', c.dropped);
}

section('Another build cannot be opened under a running one (B20-C08)');
{
  const { c } = sessions();
  c._DEV.busy = true;
  run(c, "_sessResume('B')");
  ok(c._activeSession.dev === 'A' && c._DEV.curCode === 'A saved', 'the switch is refused while A is building', c._activeSession.dev);
  ok(c.toasts.length === 1 && /still running/.test(c.toasts[0]), 'and the person is told why', c.toasts);
}

/* ── Chat ─────────────────────────────────────────────────────────────── */
section('A streaming answer is saved into its own chat (B20-C05)');
{
  const c = ctx({ S: { cur: 'A', convs: [{ id: 'A', msgs: [] }, { id: 'B', msgs: [{ r: 'u', c: 'B-private' }] }] }, newConvObj: () => ({ id: 'new', msgs: [] }), _autoTitle: () => {}, _autoSave: () => {}, renderHist: () => {} });
  run(c, 'const getCurConv = ()=>S.convs.find(c=>c.id===S.cur); const getMsgs = ()=>getCurConv()?.msgs||[]; let _streamSaveT=0, _streamSaveConv=null;');
  run(c, fns('_ensureConv', '_convOwning', 'setMsgs', '_setMsgsStreaming', '_streamSaveFlush'));
  run(c, "const own=getMsgs(); own.push({r:'u',c:'A-private'},{r:'a',c:'A-answer'}); setMsgs(own); S.cur='B'; _setMsgsStreaming(own); setMsgs(own);");
  const [A, B] = c.S.convs;
  ok(B.msgs.length === 1 && B.msgs[0].c === 'B-private', 'the chat switched to keeps its own messages', B.msgs);
  ok(A.msgs.length === 2 && A.msgs[1].c === 'A-answer', 'and the answer is in the chat it was asked in', A.msgs);
}

section('A streaming answer is drawn only in its own chat');
{
  const ui = readFileSync(join(ROOT, 'src/app/05-ui-blocks.js'), 'utf8');
  ok(/if\(S\.cur !== _turnConvId\)\{\s*_setMsgsStreaming\(msgs\);/.test(ui), 'tokens for a chat that is not on screen are saved, not painted into the open chat');
  ok(/\(_busyHere\(\)\?'<div class="mr">/.test(ui), 'and the typing dots show only in the chat that is answering');
  const st = readFileSync(join(ROOT, 'src/app/02-state.js'), 'utf8');
  const def = (st.match(/function _busyHere\(\)\{[^\n]*\}/) || [''])[0];
  const here = (turns, cur) => new Function('S', '_TURNS', '_turnKey', def + '; return _busyHere();')({ cur }, new Map(turns.map(k => [k, {}])), c => c || '_');
  ok(here(['A'], 'A') && !here(['A'], 'B') && !here([], 'A') && here(['A', 'B'], 'B'),
     'busy "here" means a turn is running in the chat on screen', def);
}

/* Until Dec 24 it was dropped in silence when another chat was opened meanwhile; now it goes to the one it was typed in. */
section('Send pressed while a file is being read goes to its own chat, never another (B20-C06)');
{
  const ta = { value: 'A request', style: {} };
  const c = ctx({ S: { cur: 'A', convs: [{ id: 'A', msgs: [] }, { id: 'B', msgs: [{ r: 'u', c: 'B original' }] }], user: { email: 'u@example.invalid' }, busy: false, att: null },
    $: (x) => x === 'mta' ? ta : null, _draftClear: () => {}, quotaLocked: () => false, _tokScript: () => 1, LONG_MSG_DIRECT_TOKENS: 1e6,
    renderChatMsgs: () => {}, renderHist: () => {}, _draftTimer: 0, _libKeep: async () => {}, AMVUsage: undefined, _busyHere: () => false, _turnBegin: () => ({}),
    /* The device's pace check runs before anything is consumed (AMV21-119); this send is within it. */
    AEGIS: { check: () => ({ ok: true }), log: () => {} },
    /* The list a message waits in (waiting.js) is the page's own file; what is handed to it is what counts. */
    waiting: [], saveStr: () => {}, _draftIndexDrop: () => {}, _waitPut: async (x) => { c.waiting.push(x); return true; } });
  run(c, "let _attSend=''; const getCurConv=()=>S.convs.find(x=>x.id===S.cur); const getMsgs=()=>getCurConv().msgs; let _sent=null; const setMsgs=m=>{_sent=m;}; async function _callAI(m){ _called=m; } let _called=null; var _attWait=null; globalThis.__reading=()=>{ _attWait=new Promise(r=>{ globalThis.__unblock=r; }); };");
  run(c, fns('_waitWhole', '_sentFrom', 'sendMsg'));
  /* Somebody opens another chat, whose own unfinished words are in the box by then. */
  run(c, '__reading()'); const away = run(c, 'sendMsg()'); c.S.cur = 'B'; ta.value = 'half a thought'; c.__unblock(); await away;
  ok(!c.S.convs[0].msgs.length && c.S.convs[1].msgs.length === 1 && ta.value === 'half a thought', 'the chat on screen gets nothing, and its own unfinished words stay', c.S.convs);
  ok(c.waiting.length === 1 && c.waiting[0].to === 'A' && c.waiting[0].text === 'A request', 'the chat it was typed in has it, once, with the words of the press', c.waiting);
  run(c, '__reading()'); c.S.cur = 'A'; ta.value = 'A request'; const stayed = run(c, 'sendMsg()'); c.__unblock(); await stayed;
  ok(c.S.convs[0].msgs.some(m => m.c === 'A request') && c.S.convs[1].msgs.length === 1 && c.waiting.length === 1, 'and somebody who stays has it sent, in the chat it was typed in', c.S.convs);
}

/* ── Studio ───────────────────────────────────────────────────────────── */
function studio() {
  const pending = [];
  const c = ctx({ _rid: () => Math.random().toString(36).slice(2), _sessTouch: () => {}, _persistSessions: () => {}, _studioShowCanvas: () => {}, _studioStatus: () => {},
    _studioRenderPreview: (h) => { c.shown = h; }, _studioRenderArtifacts: () => {}, dnaPromptBlock: () => '', _DNA: {} /* the page's DNA; a design remembers its token version from it */, _userStyle: () => '', _sectionModel: () => '', _QUALITY_UI: '', _STUDIO_HONEST: '', _REPLY_RULE: '', _studioMade: () => '', _studioSaveAway: () => {}, DSN_VERSIONS: 30, DSN_CHARS: 400000, DSN_WORDS: 400,
    /* Nothing waits and nobody is out of usage here (waiting.js, 02-state.js). */
    _STUDIO_RUN: new Map(), quotaLocked: () => false, _outOfUsage: () => false, _isAbort: () => false, _waitEnded: () => {}, _studioSendShow: () => {},
    extractCode: (s) => s, $: () => ({ value: 'refine it' }), _boxFiles: { studio: [] }, _boxGive: () => [], _boxMsg: (t) => t, _boxKept: new WeakMap(), _boxBlocks: async () => [], _errText: (e) => String(e), _STUDIO: { artifacts: [], activeId: '', prompt: '' },
    aiComplete: (prompt) => new Promise(resolve => pending.push(resolve)) });
  run(c, fns('_studioActive', '_studioNewArtifact', '_studioTrim', '_studioSetHTML', '_studioIsShown', '_studioRead', '_studioAsk', '_studioTalk', '_studioTake', '_studioBusy', '_studioSaid', '_studioTurn', '_studioFirst', '_studioCreate', '_studioRefine'));
  return { c, pending };
}
section('Two designs started together each get their own (B20-C01)');
{
  const { c, pending } = studio();
  const a = run(c, "_studioCreate('Page A')"), b = run(c, "_studioCreate('Page B')");
  pending[1]('<html>B</html>'); await b; pending[0]('<html>A</html>'); await a;
  const [A, B] = c._STUDIO.artifacts;
  ok(A.html === '<html>A</html>' && B.html === '<html>B</html>', 'A holds A and B holds B, whichever finished first', [A.html, B.html]);
  ok(c.shown === '<html>B</html>', 'and the preview shows the one on screen', c.shown);
}
section('A refine lands on the design it was asked for (B20-C02)');
{
  const { c, pending } = studio();
  const a = run(c, "_studioCreate('Page A')"); pending[0]('<html>A</html>'); await a;
  const b = run(c, "_studioCreate('Page B')"); pending[1]('<html>B</html>'); await b;
  run(c, '_STUDIO.activeId=_STUDIO.artifacts[0].id'); const r = run(c, '_studioRefine()');
  run(c, '_STUDIO.activeId=_STUDIO.artifacts[1].id'); pending[2]('<html>A refined</html>'); await r;
  const [A, B] = c._STUDIO.artifacts;
  ok(A.html === '<html>A refined</html>' && B.html === '<html>B</html>', 'A is refined and B is untouched', [A.html, B.html]);
}

/* ── Code Lab ─────────────────────────────────────────────────────────── */
section('A large file\'s audit keeps every section, and no section is over its size (B20-C03, B20-C04)');
{
  const c = ctx({ _sectionModel: () => '' });
  run(c, fns('_labChunks', 'analyzeCodeLarge'));
  const long = run(c, "_labChunks('x'.repeat(250000), 42000)");
  ok(long.length === 6 && long.every(x => x.text.length <= 42000) && long.map(x => x.text).join('') === 'x'.repeat(250000), 'one 250,000-character line becomes six pieces that fit, and nothing is lost', long.map(x => x.text.length));
  ok(long.every(x => x.start === 1 && x.parts === 6), 'each saying which part of line 1 it is', long.map(x => [x.part, x.parts]));
  const prompts = [];
  run(c, "let i=0; async function analyzeCode(){ i++; return 'finding-'+i+' '+'x'.repeat(59000)+' END_FINDING_'+i; }");
  c.aiComplete = async (p) => { prompts.push(p); return 'merged ' + prompts.length + ' ' + (p.match(/END_FINDING_\d+/g) || []).join(','); };
  const code = Array.from({ length: 6000 }, (_, i) => 'const line_' + i + ' = "' + 'x'.repeat(65) + '";').join('\n');
  const n = run(c, `_labChunks(${JSON.stringify(code)}).length`);
  await run(c, `analyzeCodeLarge(${JSON.stringify(code)},'js','bugs')`);
  const all = prompts.join('\n');
  const reached = Array.from({ length: n }, (_, k) => all.includes('END_FINDING_' + (k + 1)));
  ok(n > 2 && reached.every(Boolean), 'every section\'s findings reach a merge, the last one included', { sections: n, missing: reached.map((r, k) => r ? 0 : k + 1).filter(Boolean) });
  ok(prompts.every(p => p.length < 120000), 'and no merge is asked for more than fits', prompts.map(p => p.length));
}

section('Lab changes a large file by exact edits, never by a whole-file rewrite (B20-C10)');
{
  const tail = 'const LAST_REQUIRED = 2;';
  const code = 'const start = 1;\n' + '/* filler */\n'.repeat(10000) + tail;
  const ta = { value: 'change start to 3', style: {} }, editor = { value: code, dispatchEvent() {} };
  const mk = (reply) => {
    const c = ctx({ _LAB: { busy: false, lang: 'js', code, chat: [] }, $: (id) => id === 'lab-ask' ? ta : id === 'lab-code' ? editor : null, _labChatRender: () => {},
      _labBusy: () => {}, _labStat: () => {}, _sectionModel: () => '', _sessTouch: () => {}, Event: class {}, LAB_WHOLE_FILE_MAX: 24000, LAB_PROMPT_CODE_MAX: 120000, _REPLY_RULE: '',
      aiComplete: async (prompt, sys) => { c.sys = sys; return reply; } });
    run(c, fns('_labProposed', '_labAsk'));
    return c;
  };
  ta.value = 'change start to 3'; editor.value = code;
  let c = mk('```js\nconst start = 3;\n```');
  await run(c, '_labAsk()');
  ok(editor.value === code, 'a whole-file reply to a large file is not pasted over it', editor.value.length);
  ok(/too large to return whole/.test(c.sys), 'because a large file is asked for exact edits, not the whole file', c.sys.slice(0, 80));
  ta.value = 'change start to 3';
  c = mk('Done.\n<<<<<<< FIND\nconst start = 1;\n=======\nconst start = 3;\n>>>>>>> REPLACE');
  await run(c, '_labAsk()');
  ok(editor.value.startsWith('const start = 3;') && editor.value.endsWith(tail) && editor.value.length === code.length, 'an exact edit changes that line and keeps the rest, tail included', editor.value.slice(-30));
  ta.value = 'again'; editor.value = code;
  c = mk('<<<<<<< FIND\n/* filler */\n=======\n/* x */\n>>>>>>> REPLACE');
  await run(c, '_labAsk()');
  ok(editor.value === code && /could not place/.test(c._LAB.chat[c._LAB.chat.length - 1].text), 'an edit that matches more than once changes nothing, and says so', c._LAB.chat.slice(-1));
}

section('Debug and Run Agents replace the editor only with a whole, current file (B20-A08)');
{
  const el = { value: '', dispatchEvent() {} };
  const c = ctx({ $: () => el, _LAB: {}, Event: class {} });
  run(c, fns('_labReplaceWhole'));
  const orig = 'a\n'.repeat(1000);
  el.value = orig;
  ok(run(c, '_labReplaceWhole')(orig, orig + 'b', { verified: true }) === '' && el.value === orig + 'b', 'a whole result for the code that was sent replaces it');
  el.value = orig + 'typed';
  ok(/changed while AMV was working/.test(run(c, '_labReplaceWhole')(orig, 'new', { verified: true })) && el.value === orig + 'typed', 'not over code typed meanwhile');
  el.value = orig;
  ok(/larger than this mode/.test(run(c, '_labReplaceWhole')(orig, orig + 'x', { sentWhole: false })) && el.value === orig, 'not when only part of the file was sent');
  ok(/larger than this mode/.test(run(c, '_labReplaceWhole')(orig, orig.slice(0, 300), {})) && el.value === orig, 'and not a far shorter result that never ran - a reply that ran out');
  const src = readFileSync(join(ROOT, 'src/app/14-engine.js'), 'utf8');
  ok(/_labReplaceWhole\(code, res\.code, \{ verified: !!res\.success \}\)/.test(src) && /_labReplaceWhole\(code, res\.code, \{ sentWhole: code\.length <= LAB_AGENT_CODE_MAX/.test(src), 'Debug and Run Agents both go through it');
}

/* ── Build ────────────────────────────────────────────────────────────── */
/* A queued instruction leaves the queue only when it is sent (B20-C07): the queue is a list of its own now
   (waiting.js) and is driven in the browser - what-you-type-while-it-works-is-not-thrown-away. */

section('A long generation says when it ran out of room (B20-C09)');
{
  const c = ctx({ S: { model: 'x' }, AMV_API: { ready: async () => {} }, _aiBase: () => '/x', _aiHeaders: () => ({}), _aiStopLink: () => ({ begin: () => '', end: () => {}, signal: undefined }), _usageTag: () => ({}),
    _langInstruction: () => '', fetchDeadline: async () => ({ ok: true, headers: { get: () => '' } }), _isAbort: () => false, _AI_LAST: {}, _resolveModel: (m) => m, _modelString: (m) => m,
    _aiContent: (p) => p, _aiReadStream: async () => ({ content: [{ text: 'part of a file' }], stop_reason: 'max_tokens' }) });
  run(c, fns('aiCompleteLong'));
  let how = '';
  const out = await run(c, "aiCompleteLong('make it','',{maxRounds:2,onOutcome:o=>{globalThis.__how=o}})"); how = c.__how;
  ok(typeof out === 'string' && how === 'incomplete', 'the text is returned, and the run is reported as not finished', { how, out });
  c._aiReadStream = async () => ({ content: [{ text: 'done' }], stop_reason: 'end_turn' });
  await run(c, "aiCompleteLong('make it','',{maxRounds:2,onOutcome:o=>{globalThis.__how=o}})");
  ok(c.__how === 'complete', 'a run that finished is reported as complete', c.__how);
  const dev = readFileSync(join(ROOT, 'src/app/11b-code-workspace.js'), 'utf8');
  /* Since Build 24 audit D12 every way of not finishing counts, not only the length limit. */
  ok(/_DEV\.stop===true \|\| \(_how!=='complete' && _how!=='stopped'\)/.test(dev), 'and Build neither runs nor saves a program cut off that way - or any run that did not finish');
}

/* ── Handoff and Team ─────────────────────────────────────────────────── */
section('A handoff is all from the project it was asked for (L20-12)');
{
  let finish;
  const c = ctx({ _DEV: { log: [{ role: 'user', text: 'Project A' }], project: { 'a.js': { content: '// A' } } }, S: { memory: ['A memory'] }, aiComplete: () => new Promise(r => { finish = r; }) });
  run(c, fns('_ctxBuildHandoff'));
  const p = run(c, "_ctxBuildHandoff('dev')");
  c._DEV.project = { 'b.js': { content: '// B' } }; c.S.memory = ['B memory']; finish('Project A brief');
  const r = await p;
  /* No memories in a handoff since Build 24 audit D04. */
  ok(r.summary === 'Project A brief' && r.files[0] === 'a.js' && r.memory === undefined, 'summary and files are A\'s, and no memory travels', { files: r.files, memory: r.memory });
  ok(r.covered === 'all', 'and it says how much of the conversation it covers', r.covered);
}

section('A late Team screen does not replace the one now open (L20-13)');
{
  let finish;
  const mkEl = () => { const el = { isConnected: true, _kids: [], querySelector: () => null, get innerHTML() { return this._html; }, set innerHTML(v) { this._html = v; this._kids = [{ v }]; }, get firstElementChild() { return this._kids[0] || null; }, contains(k) { return this._kids.includes(k); } }; el.innerHTML = ''; return el; };
  const vc = mkEl();
  const c = ctx({ escH: (x) => x, _waitRows: () => 'rows to come', _teamProjLoad: () => new Promise(r => { finish = r; }) });
  run(c, fns('_teamWait', '_renderTeamManage'));
  run(c, '_renderTeamManage')(vc, { id: 't1' });
  vc.innerHTML = 'the Chat screen';
  c.window._renderTeamManageNow = (el, t) => { el.innerHTML = 'Team ' + t.id; };
  finish(true); await tick();
  ok(vc.innerHTML === 'the Chat screen', 'Chat stays on screen', vc.innerHTML);
  const vc2 = mkEl(); let finish2;
  c._teamProjLoad = () => new Promise(r => { finish2 = r; });
  c.window._renderTeamManageNow = undefined;
  run(c, '_renderTeamManage')(vc2, { id: 't2' });
  c.window._renderTeamManageNow = (el, t) => { el.innerHTML = 'Team ' + t.id; };
  finish2(true); await tick();
  ok(vc2.innerHTML === 'Team t2', 'and a Team screen nobody left is drawn as before', vc2.innerHTML);
}

report();
done();

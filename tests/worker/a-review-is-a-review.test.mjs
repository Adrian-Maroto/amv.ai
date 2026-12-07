/* A REVIEW IS A REVIEW, DECIDED AT THE SERVICE (Build 21 audit AMV21-71).

   The coding rules told the engine to fix a flawed approach and the quality
   rules to deliver "the better version", so somebody who asked only for a
   review could be handed a rewrite - and with a computer connected, a changed
   file. The server now reads the latest request: review-only wording keeps
   only tools that read and adds the request's scope to the system text, which
   no client can drop. Driven through /v1/messages; the upstream request is
   captured and read. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOnly } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'reviewonly.' + process.pid + '.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, _reviewOnlyAsk };\n');
const W = await import(harness + '?t=' + Date.now());
const worker = W.default;

const USER = 'reviewer@example.com';
const PW = 'A-real-Passw0rd!';
let sent = null;
let calls = 0;
const sse = () => 'data: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0}}}\n\n'
                + 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"ok"}}\n\n'
                + 'data: {"type":"message_delta","usage":{"output_tokens":10}}\n\n'
                + 'data: {"type":"message_stop"}\n\n';
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (!/model\.example/.test(u)) return { ok: true, status: 200, json: async () => ({}) };
  calls++;
  try { sent = JSON.parse(init.body); } catch (e) { sent = null; }
  return new Response(sse(), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};

function mkEnv() {
  const m = new Map(); const vals = new Map(); calls = 0;
  return {
    AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
    JWT_SECRET: 'j', ADMIN_TOKEN: 'admin-secret', APP_URL: 'https://amv.test',
    _vals: vals,
    AMV_KV: {
      _map: m,
      async get(k) { return m.has(k) ? m.get(k) : null; },
      async put(k, v) { m.set(k, v); },
      async delete(k) { m.delete(k); },
      async list({ prefix, limit } = {}) {
        const keys = [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name }));
        return { keys: limit ? keys.slice(0, limit) : keys, list_complete: true };
      },
    },
    AMV_COUNTER: withAuthOnly({
      idFromName: (n) => n,
      get: (n) => ({ async fetch(_u, init) {
        const b = JSON.parse(init.body);
        const cur = vals.get(n) || 0;
        if (b.op === 'reserve') {
          if (b.cap != null && b.cap !== Infinity && cur + b.amount > b.cap) return new Response(JSON.stringify({ allowed: false, value: cur }));
          vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: cur + b.amount }));
        }
        if (b.op === 'incr') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ value: vals.get(n) })); }
        if (b.op === 'checkCap') return new Response(JSON.stringify({ allowed: b.cap == null || cur < b.cap, value: cur }));
        if (b.op === 'rateCheck') { vals.set(n, cur + 1); return new Response(JSON.stringify({ allowed: true })); }
        if (b.op === 'claim') return new Response(JSON.stringify({ claimed: true }));
        return new Response(JSON.stringify({ allowed: true, value: cur }));
      } }),
    }),
  };
}
const ctx = { waitUntil(p) { this._p = this._p || []; if (p) this._p.push(Promise.resolve(p).catch(() => {})); },
              passThroughOnException() {}, async settle() { await Promise.all(this._p || []); } };

const call = (env, path, body, headers) => worker.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json', 'CF-Connecting-IP': '40.40.40.40' }, headers || {}),
  body: JSON.stringify(body),
}), env, ctx);

async function signedIn(env) {
  const r = await call(env, '/auth/signup', { email: USER, name: 'R', password: PW });
  const tok = (await r.json()).token;
  await W.DB.put(env, 'ent', USER, { plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}
const tool = (name) => ({ name, description: 'does ' + name, input_schema: { type: 'object', properties: {} } });
const TOOLS = [tool('read_file'), tool('list_dir'), tool('write_file'), tool('run_command'), tool('fix_code'), tool('build_app'),
  tool('deploy_site'), tool('library_search'), { type: 'web_search_20250305', name: 'web_search', max_uses: 3 }];
async function turn(env, tok, text) {
  sent = null;
  const r = await call(env, '/v1/messages', { model: 'amv-core', max_tokens: 256, tools: TOOLS,
    system: 'You are helpful.', messages: [{ role: 'user', content: text }] }, { 'Authorization': 'Bearer ' + tok });
  await r.text();
  const sys = sent ? (Array.isArray(sent.system) ? sent.system.map(b => b.text).join('\n') : String(sent.system || '')) : '';
  return { status: r.status, tools: sent ? (sent.tools || []).map(t => t.name) : [], sys };
}

const env = mkEnv();
const tok = await signedIn(env);

section('A review-only request reaches the engine as one');
{
  const r = await turn(env, tok, 'Please review this function and tell me what is wrong - do not change anything.');
  ok(r.status === 200, 'the turn is served', r.status);
  ok(!r.tools.some(n => ['write_file', 'run_command', 'fix_code', 'build_app', 'deploy_site'].includes(n)), 'no tool that changes anything is passed on', r.tools);
  ok(['read_file', 'list_dir', 'library_search', 'web_search'].every(n => r.tools.includes(n)), 'the tools that read still are', r.tools);
  ok(/SCOPE OF THIS REQUEST/.test(r.sys) && /review or explanation ONLY/.test(r.sys), 'and the scope is in the system text', r.sys.slice(-300));
}

section('An ordinary request is untouched');
{
  const r = await turn(env, tok, 'Fix the bug in this function and write the new version to disk.');
  ok(['write_file', 'run_command', 'fix_code'].every(n => r.tools.includes(n)), 'the tools that change things are passed on', r.tools);
  ok(!/SCOPE OF THIS REQUEST/.test(r.sys), 'and no review scope is added', r.sys.slice(-200));
}

section('Wording is read as said, not guessed from a topic');
{
  const yes = ['just review my code', 'Can you audit this, read-only please?', 'Explain what this does without changing it', 'review only, no edits'];
  const no = ["Don't change the API, but add a retry to the client", 'Fix this and explain why', 'check the weather in Paris', 'Write me a review of this restaurant'];
  for (const t of yes) ok(W._reviewOnlyAsk([{ role: 'user', content: t }]) === true, 'review-only: "' + t + '"');
  for (const t of no) ok(W._reviewOnlyAsk([{ role: 'user', content: t }]) === false, 'not review-only: "' + t + '"');
  ok(W._reviewOnlyAsk([{ role: 'user', content: 'just review it' }, { role: 'assistant', content: 'ok' }, { role: 'user', content: 'now fix it' }]) === false,
     'only the latest request decides');
}

section('The same rule in every language AMV is offered in');
{
  /* [language, review-only request, an ordinary request that shares a word] */
  const cases = [
    ['es', 'Revisa este código y dime qué falla, no lo cambies.', 'Arregla esto y explica por qué.'],
    ['fr', 'Relis ce code et dis-moi ce qui ne va pas, sans rien changer.', 'Corrige ce bug et explique pourquoi.'],
    ['de', 'Bitte prüfe diesen Code, aber ändere nichts.', 'Behebe den Fehler und erkläre warum.'],
    ['it', 'Rivedi questo codice senza modificare niente.', 'Correggi questo e spiega perché.'],
    ['pt', 'Revise este código e não altere nada.', 'Corrija isto e explique porquê.'],
    ['tr', 'Bu kodu incele ama hiçbir şeyi değiştirme.', 'Bu hatayı düzelt ve nedenini açıkla.'],
    ['ru', 'Проверь этот код, ничего не меняй.', 'Исправь ошибку и объясни почему.'],
    ['ar', 'راجع هذا الكود ولا تغير أي شيء.', 'أصلح هذا الخطأ واشرح السبب.'],
    ['hi', 'इस कोड की समीक्षा करो, कुछ भी मत बदलो।', 'इस बग को ठीक करो और समझाओ क्यों।'],
    ['bn', 'এই কোডটি পর্যালোচনা করুন, কিছু পরিবর্তন করবেন না।', 'এই বাগটি ঠিক করুন এবং ব্যাখ্যা দিন।'],
    ['ur', 'اس کوڈ کا جائزہ لیں، کچھ بھی تبدیل نہ کریں۔', 'اس غلطی کو ٹھیک کریں اور وضاحت کریں۔'],
    ['ta', 'இந்த குறியீட்டை மதிப்பாய்வு செய்யுங்கள், எதையும் மாற்ற வேண்டாம்.', 'இந்த பிழையை சரிசெய்து விளக்குங்கள்.'],
    ['id', 'Tolong tinjau kode ini, jangan ubah apa pun.', 'Perbaiki bug ini dan jelaskan alasannya.'],
    ['vi', 'Hãy xem xét đoạn mã này, đừng sửa gì cả.', 'Sửa lỗi này và giải thích tại sao.'],
    ['ja', 'このコードをレビューしてください。変更しないでください。', 'このバグを修正して理由を説明してください。'],
    ['ko', '이 코드를 검토해 줘. 수정하지 마.', '이 버그를 고치고 이유를 설명해 줘.'],
    ['zh', '请审查这段代码，不要修改任何东西。', '修复这个错误并解释原因。'],
  ];
  ok(cases.length === 17, 'every language AMV ships (17)', cases.length);
  for (const [lang, yes, no] of cases) {
    ok(W._reviewOnlyAsk([{ role: 'user', content: yes }]) === true, lang + ': review-only is read as said', yes);
    ok(W._reviewOnlyAsk([{ role: 'user', content: no }]) === false, lang + ': fixing and explaining is not review-only', no);
  }
  const r = await turn(env, tok, 'Проверь этот код, ничего не меняй.');
  ok(!r.tools.some(n => ['write_file', 'run_command', 'fix_code'].includes(n)) && /SCOPE OF THIS REQUEST/.test(r.sys),
     'and a Russian review-only turn reaches the engine with only reading tools and the scope', r.tools);
}

section('The page no longer promises what it cannot give');
{
  const app = readFileSync(join(ROOT, 'app.js'), 'utf8');
  ok(!/There is NO length limit/.test(app), 'no "no length limit" promise in the rules', true);
  ok(/stop at a clean checkpoint/.test(app), 'a checkpoint-and-continue rule instead', true);
  ok(!/deliver what they asked AND the better version/.test(app), 'the better version is not built unasked', true);
  ok(!/If the user's approach has a flaw, fix it and say why/.test(app), 'and a flaw in a review is described, not rewritten', true);
}

report();
done();

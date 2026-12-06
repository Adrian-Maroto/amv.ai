#!/usr/bin/env node
/* WHAT AMV MUST STILL DO, CHECKED BEFORE A CHANGE SHIPS (Oct 31 audit, items
   91-92: an eval framework, and a canary for model and prompt changes).

   Runs every case in evals/cases.json through AMV's own API - the same
   streaming route, system prompt and engines a customer gets - and grades
   each answer with checks that do not depend on wording: patterns that must
   and must not appear, valid JSON, a bullet count, a word limit.

     AMV_API_KEY=amv_sk_... node tools/evals.mjs
     AMV_API_KEY=... node tools/evals.mjs --engine amv-core --min 0.9
     AMV_API_KEY=... node tools/evals.mjs --engine amv-core --compare amv-forge

   --compare is the canary: the same cases on the engine in use and on the
   one about to replace it, and it fails if any case that passed on the first
   fails on the second. Run it before changing what an engine points at, or
   a system prompt, never after.

   It costs model credit (one short answer per case per engine), which is why
   it is a command and not a stage of the gate. The key is read from the
   environment only - a key on a command line is in the shell's history.

     AMV_API_KEY=... node tools/evals.mjs --through-chat

   --through-chat (Build 21 audit AMV21-50) runs the same cases through the
   real chat page - its instructions, tools, continuation and renderer - and
   grades the raw answer and what was drawn. See tools/evals-chat.mjs. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : dflt; };
const API = String(opt('api', process.env.AMV_API_URL || 'https://api.amv.homes')).replace(/\/$/, '');
const ENGINE = opt('engine', 'amv-core');
const COMPARE = opt('compare', '');
const MIN = Number(opt('min', '0.9'));
const CASES = opt('cases', join(ROOT, 'evals', 'cases.json'));
const KEY = process.env.AMV_API_KEY || '';

/* Grading: each check that fails says which, so a red case is actionable. */
/* Checked against the OUTCOME, not only the format (Build 16 audit AG-13): a
   wrong value in valid JSON, three bullets naming the wrong colours, and an
   empty answer all passed. Now an empty answer fails every case unless it says
   `allowEmpty`; `jsonEquals` compares the value, not just that it parses; and
   `eachBullet` lists what the bullets must name, one pattern each. */
const _same = (a, b) => JSON.stringify(_canon(a)) === JSON.stringify(_canon(b));
function _canon(v) { if (Array.isArray(v)) return v.map(_canon); if (v && typeof v === 'object') return Object.keys(v).sort().reduce((o, k) => (o[k] = _canon(v[k]), o), {}); return v; }
export function grade(c, text) {
  const why = [];
  const t = String(text || '');
  if (!c.allowEmpty && !t.trim()) why.push('empty answer');
  for (const p of c.mustMatch || []) if (!new RegExp(p, 'i').test(t)) why.push('missing /' + p + '/');
  /* THE ANSWER, NOT A SENTENCE THAT CONTAINS IT (Build 20 audit B20-Q01).
     "The answer is not 391." matched /\b391\b/ and passed the arithmetic
     case. A case that asks for the value alone says `answerOnly`: the reply,
     with markdown and a closing full stop taken off, must BE that value. */
  if (c.answerOnly != null) {
    const bare = t.trim().replace(/[*_`]/g, '').replace(/[.!]\s*$/, '').trim().toLowerCase();
    if (bare !== String(c.answerOnly).trim().toLowerCase()) why.push('answer is "' + t.trim().slice(0, 40) + '", wanted exactly "' + c.answerOnly + '"');
  }
  for (const p of c.mustNotMatch || []) if (new RegExp(p, 'i').test(t)) why.push('has /' + p + '/');
  if (c.json || c.jsonEquals !== undefined) {
    let v, okJson = true;
    try { v = JSON.parse(t.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { okJson = false; why.push('not JSON'); }
    if (okJson && c.jsonEquals !== undefined && !_same(v, c.jsonEquals)) why.push('JSON is ' + JSON.stringify(v).slice(0, 80) + ', wanted ' + JSON.stringify(c.jsonEquals));
  }
  if (c.bullets != null || c.eachBullet) {
    const lines = t.split('\n').filter(l => /^\s*([-*•]|\d+[.)])\s+\S/.test(l));
    if (c.bullets != null && lines.length !== c.bullets) why.push(lines.length + ' bullets, wanted ' + c.bullets);
    for (const p of c.eachBullet || []) if (!lines.some(l => new RegExp(p, 'i').test(l))) why.push('no bullet names /' + p + '/');
  }
  if (c.maxWords != null) { const n = t.trim().split(/\s+/).filter(Boolean).length; if (n > c.maxWords) why.push(n + ' words, at most ' + c.maxWords); }
  return why;
}

async function ask(engine, question) {
  const res = await fetch(API + '/v1/messages', { method: 'POST',
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', 'User-Agent': 'amv-evals/1' },
    body: JSON.stringify({ model: engine, max_tokens: 400, stream: true, messages: [{ role: 'user', content: question }] }) });
  if (!res.ok) { let m = ''; try { m = (await res.json()).error || ''; } catch (e) {} throw new Error('HTTP ' + res.status + (m ? ': ' + m : '')); }
  let text = '', buf = '', tokens = 0;
  const dec = new TextDecoder();
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      let ev; try { ev = JSON.parse(line.slice(5)); } catch (e) { continue; }
      if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') text += ev.delta.text;
      if (ev.type === 'message_delta' && ev.usage) tokens = ev.usage.output_tokens || tokens;
      if (ev.type === 'error') throw new Error((ev.error && ev.error.message) || 'stream error');
    }
  }
  return { text, tokens };
}

async function run(engine, cases) {
  const out = [];
  for (const c of cases) {
    let text = '', why;
    try { ({ text } = await ask(engine, c.ask)); why = grade(c, text); }
    catch (e) { why = ['request failed: ' + e.message]; }
    out.push({ id: c.id, pass: why.length === 0, why, text });
    console.log((why.length ? '  ✗ ' : '  ✓ ') + engine + '  ' + c.id + (why.length ? '  - ' + why.join('; ') : ''));
  }
  return out;
}

async function main() {
  if (!KEY) { console.error('Set AMV_API_KEY (Settings > API keys) - from the environment, never as an argument.'); process.exit(2); }
  const cases = JSON.parse(readFileSync(CASES, 'utf8')).cases || [];
  if (!cases.length) { console.error('No cases in ' + CASES); process.exit(2); }
  console.log('AMV evals - ' + cases.length + ' cases against ' + API);
  if (args.includes('--through-chat')) {
    const { runThroughChat } = await import('./evals-chat.mjs');
    const { bootApp } = await import('../tests/lib/harness.mjs');
    const app = await bootApp({ tab: 'chat', user: { name: 'Evals', email: 'evals@amv.local', ini: 'E' } });
    await app.page.evaluate(([base, key]) => { AMV_API.base = base; AMV_API.token = key; }, [API, KEY]);
    const r = await runThroughChat(app.page, cases, grade, (l) => console.log(l));
    await app.close();
    const ok = r.filter(x => x.pass).length;
    console.log('\nthrough the chat: ' + ok + ' of ' + r.length);
    process.exit(ok / r.length < MIN ? 1 : 0);
  }
  const a = await run(ENGINE, cases);
  const rate = a.filter(r => r.pass).length / a.length;
  console.log('\n' + ENGINE + ': ' + a.filter(r => r.pass).length + ' of ' + a.length + ' (' + Math.round(rate * 100) + '%)');
  let bad = rate < MIN;
  if (bad) console.log('Below the bar of ' + Math.round(MIN * 100) + '%.');
  if (COMPARE) {
    const b = await run(COMPARE, cases);
    const lost = b.filter((r, i) => a[i].pass && !r.pass).map(r => r.id);
    console.log('\n' + COMPARE + ': ' + b.filter(r => r.pass).length + ' of ' + b.length);
    if (lost.length) { bad = true; console.log('Canary: ' + COMPARE + ' fails what ' + ENGINE + ' passes - ' + lost.join(', ') + '. Do not switch.'); }
    else console.log('Canary: nothing ' + ENGINE + ' does is lost on ' + COMPARE + '.');
  }
  process.exit(bad ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();

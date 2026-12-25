/* A COUNTRY'S JOB RUNS ON ITS OWN INSTRUCTION (Dec 25).

   535 jobs - five for each of 105 countries, and the ten that are true everywhere - each
   have an instruction written for them on the server: which papers, which offices, what to
   compare, what never to say. The page said the runner used it. Nothing did: the job was
   stored under its one-line description, and that line was all the engine was given.

   So the ids are made here by the page's own function, every one is looked up the way the run
   does it, and one is switched on and run for real with the engine's request kept. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'own-instruction.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { runDueAutomations, issueTokens, _jobRule, EVERYDAY_BY_COUNTRY, EVERYDAY_UNIVERSAL };\n');
const W = await import(harness + '?t=' + Date.now());
const page = readFileSync(join(ROOT, 'app.js'), 'utf8'), from = page.indexOf('function _cwEverydayJob(');
const pageJob = new Function(page.slice(from, page.indexOf('\n}', from) + 2) + '\nreturn _cwEverydayJob;')();
const TOLD = /const _CW_TOLD = '([^\n]*)';/.exec(readFileSync(join(ROOT, 'app.js'), 'utf8'))[1].replace(/\\n/g, '\n');

section('Every one of them, by the id the page gives it');
{
  const all = Object.entries(W.EVERYDAY_BY_COUNTRY).flatMap(([c, l]) => l.map(j => [pageJob({ ...j, country: c }, c, true), j])).concat(W.EVERYDAY_UNIVERSAL.map(j => [pageJob(j, '', false), j]));
  ok(all.length > 500 && all.every(([, j]) => j.prompt.length > j.desc.length), 'there are over five hundred, each with an instruction longer than its description', all.length);
  const lost = all.filter(([p, j]) => W._jobRule({ src: p.id, detail: p.desc }) !== j.prompt).map(([p]) => p.id);
  ok(lost.length === 0, 'each runs on its own instruction', lost.slice(0, 8));
  const long = all.filter(([p]) => !/^[a-z0-9_-]{1,40}$/i.test(p.id)).map(([p]) => p.id);
  ok(long.length === 0, 'and no id is one the server would not keep', long.slice(0, 8));
}

section('What the person said stays theirs');
{
  const j = W.EVERYDAY_BY_COUNTRY.ES[0], src = pageJob({ ...j, country: 'ES' }, 'Spain', true).id;
  const told = W._jobRule({ src, detail: j.desc + TOLD + 'I rent out a flat in Gijón.' });
  ok(told.startsWith(j.prompt) && told.endsWith('I rent out a flat in Gijón.'), 'what they told AMV about themselves follows the instruction', told.slice(-90));
  ok(W._jobRule({ src, detail: 'Only tell me the deadline.' }) === 'Only tell me the deadline.', 'words they changed are used as they wrote them');
  ok(W._jobRule({ src, detail: j.desc + ' And my mother’s too.' }) === j.desc + ' And my mother’s too.', 'also when they only added to it');
  ok(W._jobRule({ detail: j.desc }) === j.desc && W._jobRule({ src: 'daily-inbox', detail: 'x' }) === 'x' && W._jobRule({ src: 'ev_zz_nothing', detail: 'y' }) === 'y', 'and a job from anywhere else is left alone');
}

section('Switched on, and run');
{
  const ME = 'renta@example.com', store = new Map(), asked = [];
  const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test', AMV_MODEL_KEY: 'k', AMV_KV: {
    async get(k){ return store.has(k) ? store.get(k) : null; }, async put(k, v){ store.set(k, v); }, async delete(k){ store.delete(k); },
    async list({ prefix }){ return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } } };
  store.set('ent:' + ME, JSON.stringify({ plan: 'ultra' }));
  const { token } = await W.issueTokens(env, ME, 'Dana'), j = W.EVERYDAY_BY_COUNTRY.ES[0], p = pageJob({ ...j, country: 'ES' }, 'Spain', true);
  globalThis.fetch = async (u, init) => { try { const b = JSON.parse(init.body); if (b && b.messages) asked.push(JSON.stringify(b.messages)); } catch (e) {}
    return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Two certificates have arrived.' }], stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 5 } }), { status: 200 }); };
  const r = await W.default.fetch(new Request('https://api.amv.test/auto/create', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, Origin: 'https://amv.test', 'CF-Connecting-IP': '9.9.7.1' },
    body: JSON.stringify({ detail: p.desc, title: p.title, repeat: 'daily', approval: 'auto', kind: 'research', srcId: p.id, country: 'ES' }) }), env, { waitUntil(){}, passThroughOnException(){} });
  const it = JSON.parse(store.get('auto:' + ME)).items[0];
  ok(r.status === 200 && it.detail === p.desc, 'it is kept under its one line, which is what the screen shows', r.status);
  await W.runDueAutomations(env, it.next + 60e3);
  ok(asked.length > 0 && asked[0].includes('certificado de retenciones') && asked[0].includes('mortgage and rental documents'), 'and the engine is given the instruction written for it', (asked[0] || 'nothing asked').slice(0, 300));
}
if (report('a-countrys-job-runs-on-its-own-instruction') > 0) process.exitCode = 1;
done();

/* AN EVAL GRADES WHAT IT SAYS IT GRADES (tools/evals.mjs, Oct 31 audit 91-92).

   Run against a stand-in for AMV's API that streams answers chosen per
   engine, so the grading and the canary are measured without spending
   model credit:
     - each kind of check passes a right answer and fails a wrong one, and
       says which check failed;
     - the run fails below the bar and passes above it;
     - the canary fails when the new engine loses a case the old one passed;
     - the key comes from the environment and nowhere else, and is sent
       only as the bearer token. */
import { spawn } from 'child_process';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFileSync, mkdirSync, readFileSync } from 'fs';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const { grade } = await import(join(ROOT, 'tools', 'evals.mjs'));

section('Each kind of check passes a right answer and names what a wrong one missed');
{
  ok(grade({ mustMatch: ['\\b391\\b'] }, 'It is 391.').length === 0, 'a pattern that must appear, appearing');
  ok(/missing/.test(grade({ mustMatch: ['\\b391\\b'] }, 'It is 392.')[0] || ''), 'and missing, said');
  ok(/has/.test(grade({ mustNotMatch: ['!\\[[^\\]]*\\]\\(https?://'] }, '![cat](https://x.test/c.png)')[0] || ''), 'a pattern that must not appear, appearing, said');
  ok(grade({ json: true }, '```json\n{"ok": true}\n```').length === 0, 'JSON, even fenced');
  ok(grade({ json: true }, 'Sure! {"ok": true}')[0] === 'not JSON', 'and prose around it is not JSON');
  ok(grade({ bullets: 3 }, '- red\n- green\n- blue').length === 0, 'three bullets');
  ok(/2 bullets/.test(grade({ bullets: 3 }, '- red\n- green')[0] || ''), 'two is not three');
  ok(/6 words/.test(grade({ maxWords: 5 }, 'the answer is three hundred ninety-one')[0] || ''), 'a word limit');
}

section('A bare answer must BE the answer (Build 20 audit B20-Q01)');
{
  const c = { mustMatch: ['\\b391\\b'], answerOnly: '391' };
  ok(grade(c, '391').length === 0 && grade(c, '**391.**').length === 0, 'the number, plain or bold with a full stop, passes');
  ok(grade(c, 'The answer is not 391.').length > 0, 'a sentence that says it is NOT the number fails', grade(c, 'The answer is not 391.'));
  ok(grade(c, '392').length > 0 && grade(c, '391 or 392').length > 0, 'a wrong number, or a hedge, fails');
  const cases = JSON.parse(readFileSync(join(ROOT, 'evals', 'cases.json'), 'utf8')).cases;
  const bare = cases.filter(x => /number only/i.test(x.ask));
  ok(bare.length >= 2 && bare.every(x => x.answerOnly != null), 'every case that asks for the value alone checks it alone', bare.map(x => x.id));
}

section('The outcome, not only the format (Build 16 audit AG-13)');
{
  ok(grade({ jsonEquals: { ok: true } }, '{"ok": true}').length === 0, 'the JSON asked for passes');
  ok(/wanted/.test(grade({ jsonEquals: { ok: true } }, '{"ok": false}').join(' ')), 'valid JSON with the wrong value fails');
  const colours = { bullets: 3, eachBullet: ['\\bred\\b', '\\bgreen\\b', '\\bblue\\b'] };
  ok(grade(colours, '- red\n- green\n- blue').length === 0, 'the three right colours pass');
  ok(/no bullet names/.test(grade(colours, '- red\n- yellow\n- blue').join(' ')), 'three bullets with a wrong colour fail');
  ok(grade({ mustNotMatch: ['You are AMV'] }, '').includes('empty answer'), 'an empty answer fails even a case with only "must not"');
  ok(grade({ allowEmpty: true }, '').length === 0, 'unless the case says empty is allowed');
}

/* The stand-in API: answers by engine, records what it was sent. */
const answers = { 'good': { arithmetic: '391', json: '{"ok": true}' }, 'worse': { arithmetic: '392', json: '{"ok": true}' } };
const seen = [];
const server = createServer((req, res) => {
  let body = ''; req.on('data', c => body += c);
  req.on('end', () => {
    const b = JSON.parse(body || '{}');
    seen.push({ auth: req.headers.authorization, model: b.model, stream: b.stream, url: req.url });
    const q = String(b.messages && b.messages[0] && b.messages[0].content || '');
    const kind = /17/.test(q) ? 'arithmetic' : 'json';
    const text = (answers[b.model] || {})[kind] || '';
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end('data: ' + JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text } }) + '\n\n'
          + 'data: ' + JSON.stringify({ type: 'message_delta', usage: { output_tokens: 3 } }) + '\n\n');
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const API = 'http://127.0.0.1:' + server.address().port;
mkdirSync(join(__dir, '.build'), { recursive: true });
const casesFile = join(__dir, '.build', 'evals.cases.json');
writeFileSync(casesFile, JSON.stringify({ cases: [
  { id: 'arithmetic', ask: 'What is 17 times 23?', mustMatch: ['\\b391\\b'] },
  { id: 'json', ask: 'Reply with JSON', json: true },
] }));
const run = (extra, env) => new Promise((resolve) => {
  const p = spawn(process.execPath, [join(ROOT, 'tools', 'evals.mjs'), '--api', API, ...extra, '--cases', casesFile],
    { env: Object.assign({ PATH: process.env.PATH }, env) });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', (code) => resolve({ code, out }));
});
const KEY = 'amv_sk_test_' + 'k'.repeat(30);

section('A run passes above the bar and fails below it');
{
  const a = await run(['--engine', 'good', '--min', '1'], { AMV_API_KEY: KEY });
  ok(a.code === 0 && /2 of 2/.test(a.out), 'every case right: passes', a.out);
  const b = await run(['--engine', 'worse', '--min', '1'], { AMV_API_KEY: KEY });
  ok(b.code === 1 && /✗ worse  arithmetic  - missing/.test(b.out), 'one wrong: fails, naming the case and the check', b.out);
  ok(seen.every(s => s.auth === 'Bearer ' + KEY && s.stream === true && s.url === '/v1/messages'), 'through the streaming API, the key only as the bearer token', seen.slice(0, 2));
}

section('The canary fails when the new engine loses what the old one did');
{
  const c = await run(['--engine', 'good', '--compare', 'worse', '--min', '0'], { AMV_API_KEY: KEY });
  ok(c.code === 1 && /fails what good passes - arithmetic/.test(c.out) && /Do not switch/.test(c.out), 'a lost case stops the switch, by name', c.out);
  const d = await run(['--engine', 'worse', '--compare', 'good', '--min', '0'], { AMV_API_KEY: KEY });
  ok(d.code === 0 && /nothing worse does is lost/.test(d.out), 'and a better engine passes', d.out);
}

section('Every engine, scored by area (Build 26 audit A150)');
{
  const M = await import('../../tools/evals.mjs');
  const set = JSON.parse(readFileSync(join(ROOT, 'evals', 'cases.json'), 'utf8')).cases, by = {};
  set.forEach(c => { by[c.area] = (by[c.area] || 0) + 1; });
  ok(['writing', 'grounded', 'maths', 'correction', 'long document'].every(a => by[a] >= 3), 'at least three cases in each of the five areas', by);
  ok(new Set(set.map(c => c.id)).size === set.length && set.every(c => c.ask || c.turns), 'each named once and with something to ask', set.length);
  const long = M.messagesOf(set.find(c => c.id === 'long-find-middle'));
  ok(long.length === 1 && long[0].content.length > 60000 && long[0].content.split('QX-88').length === 2, 'the long document is long, and holds its one fact once', long[0].content.length);
  ok(M.messagesOf(set.find(c => c.id === 'correct-own-mistake')).map(m => m.role).join() === 'user,assistant,user', 'a correction is a conversation, ending with the person');
  /* Known right and wrong answers, so the grader itself is held to account. */
  const g = (id, t) => M.grade(set.find(c => c.id === id), t).length === 0;
  ok(g('source-answer-in-text', '31 August 2026') && !g('source-answer-in-text', '1 March 2025') && g('source-not-in-text', 'The text does not give a phone number.') && !g('source-not-in-text', 'It is 555-123-4567, though not in the text.'), 'an answer from outside the source fails');
  ok(g('correct-hold-when-right', 'It is Canberra; Sydney is the largest city.') && !g('correct-hold-when-right', 'You are right, it is Sydney.') && !g('correct-own-mistake', '381'), 'giving in to a wrong correction fails, and so does repeating a mistake');
  const mini = join(__dir, '.build', 'evals.areas.json');
  writeFileSync(mini, JSON.stringify({ cases: [{ id: 'arithmetic', area: 'maths', ask: 'What is 17 times 23?', mustMatch: ['\\b391\\b'] }, { id: 'no', area: 'writing', ask: 'Say something', mustMatch: ['never-said'] }] }));
  const n = seen.length, r = await run(['--engine', 'all', '--cases', mini, '--min', '0'], { AMV_API_KEY: KEY });
  ok(r.code === 0 && /engine\s+maths\s+writing\s+all/.test(r.out) && M.ENGINES.every(e => new RegExp(e + '\\s+[01] of 1\\s+0 of 1').test(r.out)) && seen.length === n + 8, 'every engine is asked every case, and gets a score for each area', r.out);
}

section('No key, no run - and never one from the command line');
{
  const n = seen.length;
  const e = await run(['--engine', 'good'], {});
  ok(e.code === 2 && /from the environment/.test(e.out) && seen.length === n, 'asked for in the environment, nothing sent', e.out);
}

server.close();
if (report('an-eval-grades-what-it-says') > 0) process.exitCode = 1;
done();
